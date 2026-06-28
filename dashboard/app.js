const data = await fetch("./data.json", { cache: "no-store" }).then((response) => response.json());

const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: data.budget.currency || "USD",
  maximumFractionDigits: 2
});
const number = new Intl.NumberFormat("en-US");

renderStatus();
renderMetrics();
renderSpend();
renderProviders();
renderEpisodes("all");
bindFilters();

function renderStatus() {
  const strip = document.querySelector("#status-strip");
  strip.innerHTML = [
    pill(data.budget.allowRealUpload ? "YouTube upload armed" : "YouTube dry-run", data.budget.allowRealUpload ? "warn" : "good"),
    pill(data.budget.allowPaidVideoGeneration ? "Paid video armed" : "Paid video locked", data.budget.allowPaidVideoGeneration ? "warn" : "good"),
    pill(`Privacy ${data.channel.defaultPrivacyStatus || "private"}`, "good")
  ].join("");
  document.querySelector("#generated-at").textContent = `Updated ${formatDate(data.generatedAt)}`;
}

function renderMetrics() {
  const metrics = [
    ["Episodes", data.summary.totalEpisodes, `${data.summary.qaPassed} QA passed`],
    ["Retention", data.summary.retentionPassed || 0, "gates passed"],
    ["Spend", money.format(data.summary.totalCostUsd), `${money.format(data.summary.budgetLimitUsd)} limit`],
    ["Tokens", number.format(data.summary.totalTokens), `${money.format(data.summary.tokenCostUsd)} estimated`]
  ];
  document.querySelector("#metric-grid").innerHTML = metrics
    .map(([label, value, detail]) => `
      <article class="metric">
        <p class="eyebrow">${escapeHtml(label)}</p>
        <strong>${escapeHtml(String(value))}</strong>
        <span>${escapeHtml(detail)}</span>
      </article>
    `)
    .join("");
}

function renderSpend() {
  const percent = data.summary.budgetLimitUsd
    ? Math.min(100, (data.summary.totalCostUsd / data.summary.budgetLimitUsd) * 100)
    : 0;
  document.querySelector("#budget-fill").style.width = `${percent}%`;
  document.querySelector("#episode-spend").textContent = money.format(data.summary.totalCostUsd);
  document.querySelector("#budget-limit").textContent = money.format(data.summary.budgetLimitUsd);
  document.querySelector("#token-cost").textContent = money.format(data.summary.tokenCostUsd);
  document.querySelector("#total-tokens").textContent = number.format(data.summary.totalTokens);

  const entries = [...(data.usageLedger.entries || [])].slice(-5).reverse();
  document.querySelector("#usage-list").innerHTML = entries.length
    ? entries.map((entry) => `
      <div class="usage-item">
        <span>${escapeHtml(entry.source || "openai")}</span>
        <strong>${escapeHtml(entry.model || "")} · ${number.format(entry.usage?.totalTokens || 0)}</strong>
      </div>
    `).join("")
    : `<div class="empty">No token records yet.</div>`;
}

function renderEpisodes(filter) {
  const rows = data.episodes.filter((episode) => {
    if (filter === "uploaded") return Boolean(episode.upload?.videoId);
    if (filter === "sora") return Boolean(episode.sora);
    return true;
  });

  document.querySelector("#episodes").innerHTML = rows.length
    ? rows.map(renderEpisode).join("")
    : `<div class="empty">No episodes match this view.</div>`;
}

function renderEpisode(episode) {
  const videoLinks = episode.artifacts.videoFiles
    .map((file) => `<a href="../${escapeAttr(file.path)}">${escapeHtml(file.name)} (${formatBytes(file.sizeBytes)})</a>`)
    .join("");
  const uploadUrl = episode.upload?.videoId
    ? `<a href="https://www.youtube.com/watch?v=${escapeAttr(episode.upload.videoId)}" target="_blank" rel="noreferrer">${escapeHtml(episode.upload.videoId)}</a>`
    : `<span class="muted">No real upload</span>`;

  return `
    <article class="episode">
      <div>
        <div class="episode-title">${escapeHtml(episode.title || episode.topic)}</div>
        <div class="episode-meta">
          ${pill(episode.qaStatus, episode.qaStatus === "PASS" ? "good" : "warn")}
          ${pill(episode.privacyStatus || "private", "good")}
          ${episode.retention ? pill(`Retention ${episode.retention.status || "UNKNOWN"}`, episode.retention.status === "PASS" ? "good" : "warn") : ""}
          ${episode.apiReview ? pill(`API ${episode.apiReview.status || "UNKNOWN"}`, episode.apiReview.status === "PASS" ? "good" : "warn") : ""}
          ${episode.sora ? pill(`Sora ${episode.sora.status || "recorded"}`, "warn") : ""}
        </div>
      </div>
      <div class="mini-list">
        <div><strong>Date</strong> ${escapeHtml(episode.date || "")}</div>
        <div><strong>Cost</strong> ${money.format(episode.cost.totalUsd || 0)}</div>
        <div><strong>Tokens</strong> ${number.format(episode.usage.totalTokens || 0)}</div>
        <div><strong>Retention</strong> ${escapeHtml(episode.retention?.status || "not checked")}</div>
        <div><strong>API Review</strong> ${escapeHtml(episode.apiReview?.status || "not checked")}</div>
        <div><strong>YouTube</strong> ${uploadUrl}</div>
      </div>
      <div class="mini-list">
        ${videoLinks || `<span class="muted">No MP4 artifacts</span>`}
        ${episode.artifacts.captions.exists ? `<a href="../${escapeAttr(episode.artifacts.captions.path)}">captions.srt</a>` : ""}
        ${episode.artifacts.storyboard.exists ? `<a href="../${escapeAttr(episode.artifacts.storyboard.path)}">storyboard.html</a>` : ""}
      </div>
    </article>
  `;
}

function renderProviders() {
  const providers = Object.entries(data.providers.providers || {});
  document.querySelector("#providers").innerHTML = providers.map(([id, provider]) => `
    <article class="provider">
      <div class="name">${escapeHtml(id)}</div>
      ${pill(provider.enabled ? "enabled" : "disabled", provider.enabled ? "warn" : "good")}
      <div class="mini-list" style="margin-top: 10px">
        <div><strong>Kind</strong> ${escapeHtml(provider.kind || "")}</div>
        <div><strong>Estimate</strong> ${provider.estimatedCostUsd ?? provider.estimatedCostUsdFor45s ?? 0}</div>
        <div><strong>Output</strong> ${escapeHtml(provider.output || "-")}</div>
      </div>
    </article>
  `).join("");
}

function bindFilters() {
  document.querySelectorAll(".segmented button").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll(".segmented button").forEach((item) => item.classList.remove("active"));
      button.classList.add("active");
      renderEpisodes(button.dataset.filter);
    });
  });
}

function pill(text, tone = "") {
  return `<span class="pill ${tone}">${escapeHtml(String(text))}</span>`;
}

function formatDate(value) {
  if (!value) return "";
  return new Date(value).toLocaleString();
}

function formatBytes(bytes) {
  if (!bytes) return "0 B";
  if (bytes > 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  if (bytes > 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function escapeAttr(value) {
  return escapeHtml(value).replaceAll(" ", "%20");
}
