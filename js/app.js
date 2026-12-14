/* Локальное учебное демо: корзина, таймер и установка PWA.
   Все данные остаются в браузере; серверная логика не используется. */
"use strict";

const select = (selector, parent = document) => parent.querySelector(selector);
const selectAll = (selector, parent = document) => [...parent.querySelectorAll(selector)];
const money = value => Number(value).toLocaleString("ru-RU") + " ₽";
// На localhost и HTTPS корзина общая для всех страниц одного сайта.
const CART_KEY = "krug-cart";
const CART_PARAM = "_cart";
const SIZE_PRICES = { "25 см": 0, "30 см": 120, "35 см": 220 };

// В некоторых браузерах каждый file://-файл получает отдельное хранилище.
// Поэтому при открытии HTML напрямую передаём только состав заказа
// в параметре внутренних ссылок. Для обычного сайта параметр не нужен.
let useUrlCart = location.protocol === "file:";
let cartStorage = null;
for (const type of ["localStorage", "sessionStorage"]) {
  try {
    const storage = window[type];
    const probe = CART_KEY + "-probe";
    storage.setItem(probe, "1");
    if (storage.getItem(probe) !== "1") continue;
    storage.removeItem(probe);
    cartStorage = storage;
    break;
  } catch {
    // Хранилище может быть заблокировано настройками приватности.
  }
}
if (!cartStorage) useUrlCart = true;

function parseCart(raw) {
  try {
    const items = JSON.parse(raw || "[]");
    if (!Array.isArray(items)) return [];
    return items.filter(item =>
      item && Object.hasOwn(PRODUCTS, item.id) &&
      Number.isInteger(item.qty) && item.qty > 0
    ).map(item => {
      const product = PRODUCTS[item.id];
      const size = product.category === "Пицца"
        ? (Object.hasOwn(SIZE_PRICES, item.size) ? item.size : "25 см")
        : "";
      return {
        id: item.id,
        size,
        qty: item.qty,
        price: product.price + (SIZE_PRICES[size] || 0)
      };
    });
  } catch {
    return [];
  }
}

function readCart() {
  const carried = new URL(location.href).searchParams.get(CART_PARAM);
  if (useUrlCart && carried !== null) return parseCart(carried);
  try {
    return parseCart(cartStorage ? cartStorage.getItem(CART_KEY) : null);
  } catch {
    useUrlCart = true;
    return parseCart(carried);
  }
}

let cart = readCart();

// Обновляем адрес и ссылки только там, где нет общего хранилища.
// Ссылки на разделы и якоря сохраняют свои исходные параметры и #hash.
function syncCartLinks() {
  if (!useUrlCart) return;

  const state = JSON.stringify(cart);
  const current = new URL(location.href);
  current.searchParams.set(CART_PARAM, state);
  try {
    history.replaceState(history.state, "", current.href);
  } catch {
    // При ограничениях file:// достаточно переноса состояния в ссылках.
  }

  const directory = new URL("./", current);
  selectAll("a[href]").forEach(link => {
    const href = link.getAttribute("href");
    if (!href || href.startsWith("#")) return;
    try {
      const target = new URL(href, current);
      if (!target.href.startsWith(directory.href)) return;
      if (!/\.html$/i.test(target.pathname)) return;
      target.searchParams.set(CART_PARAM, state);
      link.setAttribute("href", target.href);
    } catch {
      // Некорректные и внешние ссылки не меняем.
    }
  });
}

function saveCart() {
  try {
    if (cartStorage) cartStorage.setItem(CART_KEY, JSON.stringify(cart));
  } catch {
    useUrlCart = true;
  }
  renderCart();
  syncCartLinks();
}
function total() {
  return cart.reduce((sum, item) => sum + item.price * item.qty, 0);
}
let toastTimeout;
function notify(message) {
  const toast = select("[data-toast]");
  if (!toast) return;
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.hidden = true, 2400);
}
function addProduct(id, size, delta) {
  const product = PRODUCTS[id];
  const match = cart.find(item => item.id === id && item.size === size);
  if (match) match.qty++;
  else cart.push({ id, size, price: product.price + delta, qty: 1 });
  saveCart();
  notify(product.name + " — в корзине");
}
function renderCart() {
  const count = cart.reduce((sum, item) => sum + item.qty, 0);
  selectAll("[data-cart-count]").forEach(node => node.textContent = count);
  selectAll("[data-cart-subtotal]").forEach(node => node.textContent = money(total()));
  const checkout = select("[data-checkout-link]");
  if (checkout) {
    checkout.classList.toggle("button--disabled", !count);
    checkout.setAttribute("aria-disabled", count ? "false" : "true");
    if (count) checkout.setAttribute("href", "checkout.html");
    else checkout.removeAttribute("href");
  }
  const items = select("[data-cart-items]");
  if (!items) return;
  items.replaceChildren();
  if (!cart.length) {
    const p = document.createElement("p");
    p.textContent = "Корзина пока пуста. Выберите что-нибудь вкусное в меню.";
    items.append(p);
    return;
  }
  cart.forEach((item, index) => {
    const product = PRODUCTS[item.id];
    const row = document.createElement("article");
    row.className = "cart-item";
    row.innerHTML = `<a href="product-${item.id}.html"><img src="${product.image}" alt="${product.name}"></a>
      <div class="cart-item__info"><h3>${product.name}</h3><p></p>
        <div class="cart-item__controls">
          <button class="cart-item__quantity" type="button" data-delta="-1" aria-label="Уменьшить количество">−</button>
          <span>${item.qty}</span>
          <button class="cart-item__quantity" type="button" data-delta="1" aria-label="Увеличить количество">+</button>
          <button class="cart-item__remove" type="button" data-remove>Удалить</button>
          <strong class="cart-item__total">${money(item.price * item.qty)}</strong>
        </div>
      </div>`;
    select("p", row).textContent = (item.size ? item.size + " · " : "") + money(item.price);
    selectAll("[data-delta]", row).forEach(button => button.addEventListener("click", () => {
      item.qty += Number(button.dataset.delta);
      if (item.qty <= 0) cart.splice(index, 1);
      saveCart();
    }));
    select("[data-remove]", row).addEventListener("click", () => {
      cart.splice(index, 1);
      saveCart();
    });
    items.append(row);
  });
}

// Выбор размера на странице товара.
const detail = select("[data-product]");
const currentSize = () => detail && select("input[name=size]:checked", detail);
if (detail) {
  selectAll("input[name=size]", detail).forEach(input => input.addEventListener("change", () => {
    select("[data-product-price]").textContent = money(Number(detail.dataset.basePrice) + Number(currentSize().dataset.delta));
  }));
}
selectAll("[data-add]").forEach(button => button.addEventListener("click", () => {
  const id = button.dataset.add;
  const size = currentSize();
  addProduct(id, size ? size.value : PRODUCTS[id].category === "Пицца" ? "25 см" : "", size ? Number(size.dataset.delta) : 0);
}));
renderCart();
syncCartLinks();

// При возврате из истории браузер может восстановить старую страницу
// из bfcache. Читаем актуальный состав корзины повторно.
function refreshCart() {
  if (useUrlCart) return;
  cart = readCart();
  renderCart();
}
window.addEventListener("pageshow", refreshCart);
window.addEventListener("storage", event => {
  if (event.key === CART_KEY || event.key === null) refreshCart();
});

// Имитация отправки форм без передачи персональных данных.
selectAll("[data-demo-form]").forEach(form => form.addEventListener("submit", event => {
  event.preventDefault();
  select(".form__result", form).textContent = form.dataset.demoForm;
  form.reset();
}));
const order = select("[data-order-form]");
if (order) order.addEventListener("submit", event => {
  event.preventDefault();
  if (!cart.length) {
    select("[data-order-result]").textContent = "Добавьте товары в корзину.";
    return;
  }
  select("[data-order-result]").textContent = "Заказ оформлен в учебном режиме. Спасибо!";
  cart = [];
  saveCart();
  order.reset();
});

// Обратный отсчёт до конца суток. Работает и без сети.
const countdown = select("[data-countdown]");
if (countdown) {
  function tick() {
    const end = new Date();
    end.setHours(24, 0, 0, 0);
    const seconds = Math.max(0, Math.floor((end - Date.now()) / 1000));
    const values = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
    ["hours", "minutes", "seconds"].forEach((key, i) => {
      select("[data-" + key + "]", countdown).textContent = String(values[i]).padStart(2, "0");
    });
  }
  tick();
  setInterval(tick, 1000);
}

// Регистрация Service Worker и предложение установки при первом открытии.
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(error => console.error("Service Worker:", error));
}
let installEvent;
const banner = select("#install-banner");
const installed = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
let installDismissed = false;
try {
  installDismissed = localStorage.getItem("krug-install-dismissed") === "1";
} catch {
  // При отключённом хранилище предложение всё равно отображается.
}
if (banner && !installed && !installDismissed) banner.hidden = false;
window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  installEvent = event;
});
if (banner) {
  select("#install-dismiss").addEventListener("click", () => {
    try { localStorage.setItem("krug-install-dismissed", "1"); } catch {}
    banner.hidden = true;
  });
  select("#install-button").addEventListener("click", async () => {
    if (installEvent) {
      await installEvent.prompt();
      const choice = await installEvent.userChoice;
      installEvent = null;
      if (choice.outcome === "accepted") banner.hidden = true;
    } else {
      const hint = select("#install-hint");
      hint.hidden = false;
      hint.textContent = "Откройте меню браузера и выберите «Установить приложение» или «На экран “Домой”». Для первого открытия нужен localhost или HTTPS.";
    }
  });
  window.addEventListener("appinstalled", () => banner.hidden = true);
}
