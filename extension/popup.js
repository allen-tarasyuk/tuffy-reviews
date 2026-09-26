import { request } from "./api.js";
import { productSelection } from "./dashboard-state.js";

const status = document.getElementById("connection");
const button = document.getElementById("check");
const connectionBadge = document.getElementById("connection-badge");

async function checkConnection() {
  button.disabled = true;
  status.textContent = "Checking connection…";
  connectionBadge.textContent = "Checking…";
  connectionBadge.className = "status-badge";
  try {
    const health = await request("/health");
    if (health.status !== "ok" || health.database !== "connected") {
      throw new Error("The API did not confirm the database connection.");
    }
    status.textContent = "Extension, API, and database connected.";
    connectionBadge.textContent = "Connected";
    connectionBadge.className = "status-badge connected";
  } catch (error) {
    status.textContent = error.message;
    connectionBadge.textContent = "Unavailable";
    connectionBadge.className = "status-badge error";
  } finally {
    button.disabled = false;
  }
}

button.addEventListener("click", checkConnection);
void checkConnection();

const resultList = document.getElementById("search-results-list");
const searchStatus = document.getElementById("search-status");
const input = document.getElementById("search-query");
const retryButton = document.getElementById("search-retry");
let searchVersion = 0;

function renderProduct(product, selectable = true) {
  const item = document.createElement(selectable ? "li" : "div");
  item.className = "search-result-card";
  const image = document.createElement("img");
  image.alt = "";
  image.width = 56;
  image.height = 56;
  const placeholder = document.createElement("span");
  placeholder.className = "search-image-placeholder";
  placeholder.textContent = "No image";
  let imageUrl;
  try {
    const candidate = new URL(product.image, location.href);
    if (product.image && ["https:", "chrome-extension:"].includes(candidate.protocol)) imageUrl = candidate.href;
  } catch { /* Missing or invalid images use the placeholder. */ }
  if (imageUrl) {
    image.addEventListener("error", () => image.replaceWith(placeholder), { once: true });
    image.src = imageUrl;
  }
  const details = document.createElement("div");
  const name = document.createElement("h4");
  if (selectable) {
    const open = document.createElement("button");
    open.type = "button";
    open.className = "open-product";
    open.textContent = product.productName;
    open.setAttribute("aria-label", `Open ${product.productName}`);
    open.addEventListener("click", () => {
      lastResultButton = open;
      showSection("product-section");
      void productSelection.select(product.productId);
      detailHeading.focus();
    });
    name.append(open);
  } else {
    name.textContent = product.productName;
  }
  const retailer = document.createElement("p");
  retailer.textContent = product.retailer || "Retailer unavailable";
  const price = document.createElement("p");
  price.textContent = "Price unavailable";
  if (Number.isFinite(product.price) && product.currency) {
    try {
      price.textContent = new Intl.NumberFormat("en-US", { style: "currency", currency: product.currency }).format(product.price);
    } catch { /* Keep the unavailable message for an invalid currency. */ }
  }
  const rating = document.createElement("p");
  rating.textContent = product.rating == null ? "Rating unavailable" : `Rating: ${product.rating} / 5`;
  details.append(name, retailer, price, rating);
  if (!selectable) {
    for (const [label, value] of [["Product ID", product.productId], ["Brand", product.brand], ["Product link", product.productUrl]]) {
      const field = document.createElement("p");
      field.textContent = `${label}: ${value || "Unavailable"}`;
      details.append(field);
    }
  }
  if (product.isDemo) {
    const demo = document.createElement("p");
    demo.textContent = "Sample product";
    details.append(demo);
  }
  item.append(imageUrl ? image : placeholder, details);
  return item;
}

async function search() {
  const version = ++searchVersion;
  const query = input.value.trim();
  resultList.replaceChildren();
  retryButton.hidden = true;
  input.removeAttribute("aria-invalid");
  resultList.setAttribute("aria-busy", "false");
  if (!query || query.length > 500) {
    input.setAttribute("aria-invalid", "true");
    searchStatus.textContent = !query ? "Enter a product name or link." : "Use a product name or link of 500 characters or fewer.";
    return;
  }
  searchStatus.textContent = "Searching…";
  resultList.setAttribute("aria-busy", "true");
  try {
    const matches = await request(`/api/products?q=${encodeURIComponent(query)}`);
    if (version !== searchVersion) return;
    if (!Array.isArray(matches)) throw new Error("Search results could not be loaded. Try again.");
    resultList.replaceChildren(...matches.map(product => renderProduct(product)));
    searchStatus.textContent = matches.length
      ? `${matches.length} product${matches.length === 1 ? "" : "s"} found.`
      : "No matching products found. Try another name or a saved product link.";
  } catch (error) {
    if (version !== searchVersion) return;
    searchStatus.textContent = error.message;
    if (error.status === 400 || error.status === 422) input.setAttribute("aria-invalid", "true");
    else retryButton.hidden = false;
  } finally {
    if (version === searchVersion) resultList.setAttribute("aria-busy", "false");
  }
}

document.getElementById("search-form").addEventListener("submit", event => {
  event.preventDefault();
  void search();
});
retryButton.addEventListener("click", () => void search());
// Editing the query invalidates a pending response and any previous results.
input.addEventListener("input", () => {
  searchVersion++;
  resultList.replaceChildren();
  resultList.setAttribute("aria-busy", "false");
  retryButton.hidden = true;
  input.removeAttribute("aria-invalid");
  searchStatus.textContent = "Your search results will appear here.";
});


const searchPanel = document.getElementById("product-search");
const detailPanel = document.getElementById("selected-product");
const detailHeading = document.getElementById("selected-product-heading");
const detailStatus = document.getElementById("product-detail-status");
const detailContent = document.getElementById("product-detail-content");
const detailRetry = document.getElementById("product-detail-retry");
const selectedContext = document.getElementById("selected-product-context");
let lastResultButton = null;

function showSection(sectionId) {
  document.querySelectorAll(".dashboard-section").forEach(section => {
    section.classList.toggle("active", section.id === sectionId);
  });
  document.querySelectorAll(".tab").forEach(tab => {
    const active = tab.dataset.section === sectionId;
    tab.classList.toggle("active", active);
    if (active) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  });
}
document.querySelectorAll(".tab").forEach(tab => {
  tab.addEventListener("click", () => showSection(tab.dataset.section));
});
showSection("product-section");

function clearRelatedDetails() {
  for (const id of ["reviews-loading", "reviews-results", "loading-state", "results-state", "error-state", "review-warning"]) {
    document.getElementById(id).hidden = true;
  }
  for (const id of ["review-product-name", "review-summary-text", "pros-list", "cons-list", "product-name", "review-warning", "error-message"]) {
    document.getElementById(id).replaceChildren();
  }
  for (const id of ["trust-score", "current-price", "lowest-price"]) document.getElementById(id).textContent = "--";
  document.getElementById("reviews-empty").hidden = false;
  document.getElementById("analysis-empty").hidden = false;
}

productSelection.subscribe(state => {
  const selected = state.status !== "idle";
  searchPanel.hidden = selected;
  detailPanel.hidden = !selected;
  detailContent.replaceChildren();
  detailContent.setAttribute("aria-busy", String(state.status === "loading"));
  detailRetry.hidden = state.status !== "error" || state.unavailable;
  selectedContext.hidden = !selected;
  selectedContext.textContent = state.product
    ? `Selected product: ${state.product.productName}`
    : selected ? "Product details unavailable" : "";
  clearRelatedDetails();
  document.querySelector("#reviews-empty p").textContent = state.product
    ? "Reviews are not connected for this product yet."
    : "Select a product to view its review information.";
  document.querySelector("#analysis-empty p").textContent = state.product
    ? "Analysis is not connected for this product yet."
    : "Select a product to view its analysis.";
  detailHeading.textContent = state.product?.productName || "Product details";
  if (state.status === "loading") {
    selectedContext.textContent = "Loading selected product…";
    detailStatus.textContent = "Loading product…";
  } else if (state.status === "ready") {
    detailStatus.textContent = "Product details loaded.";
    detailContent.append(renderProduct(state.product, false));
  } else if (state.status === "error") {
    detailStatus.textContent = state.unavailable
      ? "This product is no longer available. Return to search results and search again."
      : state.error;
  } else {
    detailStatus.textContent = "";
  }
});

document.getElementById("back-to-results").addEventListener("click", () => {
  productSelection.clear();
  showSection("product-section");
  if (lastResultButton?.isConnected) lastResultButton.focus();
  else input.focus();
});
detailRetry.addEventListener("click", () => {
  const { productId } = productSelection.getState();
  if (productId !== null) void productSelection.select(productId);
});
