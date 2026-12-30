$(function () {
  const BD_M3U_URL = "https://iptv-org.github.io/iptv/countries/bd.m3u";
  const BD_CHANNELS_API = "https://iptv-org.github.io/api/channels.json";
  const BD_LOGOS_API = "https://iptv-org.github.io/api/logos.json";
  const FAV_KEY = "bdtv_favorites_v1";
  const CUSTOM_KEY = "bdtv_custom_v1";
  const BLANK_IMG =
    "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

  // [id, name, group]
  const FALLBACK_BD_CHANNELS = [
    ["BTV", "BTV National", "General"],
    ["BTVWorld", "BTV World", "General"],
    ["SomoyTV", "Somoy TV", "News"],
    ["JamunaTV", "Jamuna TV", "News"],
    ["Channel24", "Channel 24", "News"],
    ["IndependentTV", "Independent TV", "News"],
    ["EkattorTV", "Ekattor TV", "News"],
    ["DBCNews", "DBC News", "News"],
    ["ATNNews", "ATN News", "News"],
    ["NTV", "NTV", "Entertainment"],
    ["RTV", "RTV", "Entertainment"],
    ["Channeli", "Channel i", "Entertainment"],
    ["ATNBangla", "ATN Bangla", "Entertainment"],
    ["Banglavision", "Banglavision", "Entertainment"],
    ["DeeptoTV", "Deepto TV", "Entertainment"],
    ["NagorikTV", "Nagorik TV", "Entertainment"],
    ["MaasrangaTV", "Maasranga TV", "Entertainment"],
    ["DeshTV", "Desh TV", "Entertainment"],
    ["BoishakhiTV", "Boishakhi TV", "Entertainment"],
    ["EkusheyTV", "Ekushey TV", "Entertainment"],
    ["GaziTV", "Gazi TV (Gtv)", "Sports"],
    ["TSports", "T Sports", "Sports"],
    ["DurontoTV", "Duronto TV", "Kids"],
    ["MyTV", "My TV", "Entertainment"],
    ["SATV", "SA TV", "Entertainment"],
    ["AsianTV", "Asian TV", "Entertainment"],
    ["BijoyTV", "Bijoy TV", "Entertainment"],
    ["AnandaTV", "Ananda TV", "Music"],
    ["NexusTV", "Nexus TV", "Documentary"],
    ["GreenTV", "Green TV", "General"],
    ["GlobalTV", "Global Television", "News"],
    ["ChannelS", "Channel S", "General"],
  ].map(([id, name, group]) => ({
    id: `${id}.bd`,
    name,
    group,
    logo: "",
    url: "",
  }));

  const videoEl = document.getElementById("tvVideo");
  const screenEl = document.getElementById("tvScreen");

  let favorites = loadJson(FAV_KEY);
  let customChannels = loadJson(CUSTOM_KEY);
  let channels = [];
  let currentIdx = 0;
  let hls = null;
  let osdTimer = null;
  let loadToken = 0;

  function escapeHtml(str) {
    const map = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };
    return String(str ?? "").replace(/[&<>"']/g, (c) => map[c]);
  }

  function loadJson(key) {
    try {
      const val = JSON.parse(localStorage.getItem(key));
      return Array.isArray(val) ? val : [];
    } catch (_) {
      return [];
    }
  }

  function saveJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  async function fetchOk(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res;
  }

  function showOsd() {
    $("#tvOsd").addClass("visible");
    clearTimeout(osdTimer);
    osdTimer = setTimeout(() => $("#tvOsd").removeClass("visible"), 3500);
  }

  function setStatus(text, cls = "bg-dark") {
    $("#streamStatusBadge")
      .removeClass(
        "bg-dark bg-success bg-danger bg-warning bg-secondary text-dark",
      )
      .addClass(cls)
      .text(text);
  }

  function showError(status, reason, cls = "bg-danger") {
    setStatus(status, cls);
    $("#errorReason").text(reason);
    $("#tvErrorOverlay").removeClass("d-none").addClass("d-flex");
  }

  function hideError() {
    $("#tvErrorOverlay").removeClass("d-flex").addClass("d-none");
  }

  function parseM3u(text) {
    const parsed = [];
    const seen = new Set();
    let current = null;

    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;

      if (line.startsWith("#EXTINF:")) {
        const attr = (key) =>
          line.match(new RegExp(`${key}="([^"]*)"`, "i"))?.[1] || "";
        const bare = line.replace(/[\w-]+="[^"]*"/g, "");
        const name = bare.slice(bare.indexOf(",") + 1).trim() || "BD Channel";
        current = {
          id: attr("tvg-id") || name,
          name,
          group: attr("group-title"),
          logo: attr("tvg-logo"),
          url: "",
        };
      } else if (!line.startsWith("#") && current) {
        if (!seen.has(line)) {
          seen.add(line);
          parsed.push({ ...current, url: line });
        }
        current = null;
      }
    }
    return parsed;
  }

  async function syncChannels() {
    const playingUrl = channels[currentIdx]?.url;
    $("#reloadApiBtn").prop("disabled", true);

    const [m3u, logos, meta] = await Promise.allSettled([
      fetchOk(BD_M3U_URL).then((r) => r.text()),
      fetchOk(BD_LOGOS_API).then((r) => r.json()),
      fetchOk(BD_CHANNELS_API).then((r) => r.json()),
    ]);

    const logoMap = {};
    if (logos.status === "fulfilled") {
      logos.value.forEach((i) => {
        if (i.channel && i.url) logoMap[i.channel] ||= i.url;
      });
    }

    const categoryMap = {};
    if (meta.status === "fulfilled") {
      meta.value.forEach((c) => {
        const cat = c.categories?.[0];
        if (c.country === "BD" && cat)
          categoryMap[c.id] = cat[0].toUpperCase() + cat.slice(1);
      });
    }

    const apiChannels = (
      m3u.status === "fulfilled" ? parseM3u(m3u.value) : []
    ).map((ch) => {
      const baseId = ch.id.split("@")[0]; // "SomoyTV.bd@SD" → "SomoyTV.bd"
      const group =
        ch.group && ch.group !== "Undefined"
          ? ch.group.split(";")[0]
          : categoryMap[baseId];
      return {
        ...ch,
        group: group || "Bangladesh",
        logo: ch.logo || logoMap[baseId] || "",
      };
    });

    channels = [
      ...customChannels,
      ...(apiChannels.length ? apiChannels : FALLBACK_BD_CHANNELS),
    ];

    $("#reloadApiBtn").prop("disabled", false);
    populateGroupFilter();
    renderChannelList();
    loadChannel(
      Math.max(
        channels.findIndex((c) => c.url && c.url === playingUrl),
        0,
      ),
    );
  }

  function populateGroupFilter() {
    const $select = $("#groupFilter");
    const current = $select.val();
    const groups = [
      ...new Set(channels.map((c) => c.group).filter(Boolean)),
    ].sort();

    $select
      .empty()
      .append(new Option(`All BD Channels (${channels.length})`, "All"))
      .append(new Option("★ Favorites", "Favorites"));
    groups.forEach((g) => $select.append(new Option(g, g)));

    $select.val(current);
    if ($select.val() === null) $select.val("All");
  }

  function applyQuality() {
    if (!hls?.levels?.length) return;

    if ($("#qualitySelect").val() === "-1") {
      hls.currentLevel = -1;
      setStatus("LIVE AUTO", "bg-success");
      return;
    }

    const score = (l) => (l.height || 0) * 1e9 + (l.bitrate || 0);
    const best = hls.levels.reduce(
      (b, l, i) => (score(l) > score(hls.levels[b]) ? i : b),
      0,
    );
    hls.currentLevel = best;
    const h = hls.levels[best].height;
    setStatus(h ? `LIVE ${h}p` : "LIVE", "bg-success");
  }

  function playVideo(token) {
    videoEl.play().catch((err) => {
      if (token === loadToken && err.name === "NotAllowedError") {
        setStatus("Press Play", "bg-secondary");
      }
    });
  }

  function resetPlayer() {
    if (hls) {
      hls.destroy();
      hls = null;
    }
    videoEl.removeAttribute("src");
    videoEl.load();
  }

  function loadChannel(idx) {
    if (!channels.length) return;
    currentIdx = (idx + channels.length) % channels.length;
    const token = ++loadToken;
    const ch = channels[currentIdx];
    const num = `BD ${String(currentIdx + 1).padStart(2, "0")}`;

    $("#osdChNum").text(num);
    $("#osdChName").text(ch.name);
    $("#osdChGroup").text(ch.group);

    if (ch.logo)
      $("#osdLogo").attr({ src: ch.logo, alt: ch.name }).removeClass("d-none");
    else $("#osdLogo").addClass("d-none").attr({ src: BLANK_IMG, alt: "" });

    hideError();
    updateFavButton();
    highlightActive();
    showOsd();
    resetPlayer();

    if (!ch.url) {
      showError(
        "No Feed",
        "No public stream URL for this channel. Use 'Add BD Stream' to supply one.",
        "bg-secondary",
      );
      return;
    }

    setStatus("Connecting...", "bg-warning text-dark");
    const isHls = ch.url.toLowerCase().includes(".m3u8");

    if (isHls && window.Hls?.isSupported()) {
      let recovered = false;
      hls = new Hls({
        lowLatencyMode: true,
        maxBufferLength: 30,
        maxMaxBufferLength: 60,
      });
      hls.loadSource(ch.url);
      hls.attachMedia(videoEl);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        applyQuality();
        playVideo(token);
      });
      hls.on(Hls.Events.ERROR, (_, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !recovered) {
          recovered = true;
          hls.recoverMediaError();
          return;
        }
        resetPlayer();
        showError(
          "Offline",
          "HLS stream failed (CORS, geo-block, or offline).",
        );
      });
    } else {
      videoEl.src = ch.url;
      playVideo(token);
    }
  }

  function renderChannelList() {
    const query = $("#channelSearch").val().trim().toLowerCase();
    const group = $("#groupFilter").val();
    const $list = $("#channelList").empty();

    channels.forEach((ch, i) => {
      const isFav = favorites.includes(ch.id);
      const matchGroup =
        group === "All" || (group === "Favorites" ? isFav : ch.group === group);
      const matchQuery =
        !query ||
        `${ch.name} ${ch.group} ${i + 1}`.toLowerCase().includes(query);
      if (!matchGroup || !matchQuery) return;

      $list.append(`
        <button type="button" class="list-group-item list-group-item-action channel-item d-flex align-items-center justify-content-between gap-2 py-2 px-2 ${i === currentIdx ? "active" : ""}" data-idx="${i}">
          <div class="d-flex align-items-center gap-2 text-truncate">
            <span class="badge bg-secondary">${String(i + 1).padStart(2, "0")}</span>
            <div class="text-truncate text-start">
              <div class="small fw-semibold text-truncate">${escapeHtml(ch.name)}</div>
              <div class="small text-secondary">${escapeHtml(ch.group)}${ch.url ? "" : " • No URL"}</div>
            </div>
          </div>
          ${isFav ? '<i class="bi bi-star-fill text-warning small" aria-hidden="true"></i>' : ""}
        </button>`);
    });

    if (!$list.children().length) {
      $list.append(
        '<div class="p-3 text-center text-secondary small">No BD channels match</div>',
      );
    }
  }

  function highlightActive() {
    $(".channel-item").removeClass("active");
    $(`.channel-item[data-idx="${currentIdx}"]`)
      .addClass("active")[0]
      ?.scrollIntoView({ block: "nearest" });
  }

  function updateFavButton() {
    const isFav = favorites.includes(channels[currentIdx]?.id);
    $("#favBtn")
      .toggleClass("btn-warning text-dark", isFav)
      .toggleClass("btn-outline-secondary", !isFav)
      .html(
        `<i class="bi ${isFav ? "bi-star-fill" : "bi-star"}" aria-hidden="true"></i>`,
      );
  }

  function syncPlayButton() {
    $("#playPauseBtn i").attr(
      "class",
      `bi ${videoEl.paused ? "bi-play-fill" : "bi-pause-fill"}`,
    );
  }

  function syncVolume() {
    const muted = videoEl.muted || videoEl.volume === 0;
    $("#muteBtn i").attr(
      "class",
      `bi ${muted ? "bi-volume-mute-fill text-danger" : "bi-volume-up-fill"}`,
    );
    $("#volumeSlider").val(muted ? 0 : videoEl.volume);
  }

  $(videoEl)
    .on("play pause emptied", syncPlayButton)
    .on("volumechange", syncVolume)
    .on("playing", () => {
      hideError();
      if (!hls) setStatus("LIVE", "bg-success");
    })
    .on("error", () => {
      if (!hls && videoEl.getAttribute("src")) {
        showError("Blocked", "Browser could not play this stream directly.");
      }
    });

  $("#channelList").on("click", ".channel-item", function () {
    loadChannel(Number($(this).data("idx")));
  });
  $("#channelSearch").on("input", renderChannelList);
  $("#groupFilter").on("change", renderChannelList);
  $("#reloadApiBtn").on("click", syncChannels);
  $("#prevChBtn").on("click", () => loadChannel(currentIdx - 1));
  $("#nextChBtn, #nextErrorBtn").on("click", () => loadChannel(currentIdx + 1));
  $("#retryBtn").on("click", () => loadChannel(currentIdx));
  $("#qualitySelect").on("change", applyQuality);
  $("#osdLogo").on("error", function () {
    $(this).addClass("d-none");
  });

  $("#playPauseBtn").on("click", () => {
    if (videoEl.paused) videoEl.play().catch(() => {});
    else videoEl.pause();
  });

  $("#muteBtn").on("click", () => {
    if (videoEl.muted || videoEl.volume === 0) {
      videoEl.muted = false;
      if (videoEl.volume === 0) videoEl.volume = 0.8;
    } else {
      videoEl.muted = true;
    }
  });

  $("#volumeSlider").on("input", function () {
    videoEl.volume = Number(this.value);
    videoEl.muted = videoEl.volume === 0;
  });

  $("#fullscreenBtn").on("click", () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (screenEl.requestFullscreen) screenEl.requestFullscreen();
    else videoEl.webkitEnterFullscreen?.();
  });

  $("#favBtn").on("click", () => {
    const ch = channels[currentIdx];
    if (!ch) return;
    favorites = favorites.includes(ch.id)
      ? favorites.filter((id) => id !== ch.id)
      : [...favorites, ch.id];
    saveJson(FAV_KEY, favorites);
    updateFavButton();
    renderChannelList();
    highlightActive();
  });

  $("#customStreamForm").on("submit", function (e) {
    e.preventDefault();
    const url = $("#customUrl").val().trim();
    const name = $("#customName").val().trim();
    if (!name) return;

    if (!customChannels.some((c) => c.url === url)) {
      const item = {
        id: `custom-${Date.now()}`,
        name,
        group: $("#customGroup").val().trim() || "Custom BD",
        logo: "",
        url,
      };
      customChannels.unshift(item);
      saveJson(CUSTOM_KEY, customChannels);
      channels.unshift(item);
    }

    $("#channelSearch").val("");
    $("#groupFilter").val("All");
    populateGroupFilter();
    renderChannelList();
    loadChannel(channels.findIndex((c) => c.url === url));
    bootstrap.Modal.getInstance(
      document.getElementById("customStreamModal"),
    )?.hide();
    this.reset();
  });

  videoEl.volume = Number($("#volumeSlider").val());
  syncChannels();
});
