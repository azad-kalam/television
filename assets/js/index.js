$(function () {
  const BD_M3U_URL = "https://iptv-org.github.io/iptv/countries/bd.m3u";
  const BD_CHANNELS_API = "https://iptv-org.github.io/api/channels.json";
  const BD_LOGOS_API = "https://iptv-org.github.io/api/logos.json";

  const FAV_KEY = "bdtv_favorites_v1";
  const CUSTOM_KEY = "bdtv_custom_v1";

  const FALLBACK_BD_CHANNELS = [
    { id: "BTV.bd", name: "BTV National", group: "General", logo: "", url: "" },
    { id: "BTVWorld.bd", name: "BTV World", group: "General", logo: "", url: "" },
    { id: "SomoyTV.bd", name: "Somoy TV", group: "News", logo: "", url: "" },
    { id: "JamunaTV.bd", name: "Jamuna TV", group: "News", logo: "", url: "" },
    { id: "Channel24.bd", name: "Channel 24", group: "News", logo: "", url: "" },
    { id: "IndependentTV.bd", name: "Independent TV", group: "News", logo: "", url: "" },
    { id: "EkattorTV.bd", name: "Ekattor TV", group: "News", logo: "", url: "" },
    { id: "DBCNews.bd", name: "DBC News", group: "News", logo: "", url: "" },
    { id: "ATNNews.bd", name: "ATN News", group: "News", logo: "", url: "" },
    { id: "NTV.bd", name: "NTV", group: "Entertainment", logo: "", url: "" },
    { id: "RTV.bd", name: "RTV", group: "Entertainment", logo: "", url: "" },
    { id: "Channeli.bd", name: "Channel i", group: "Entertainment", logo: "", url: "" },
    { id: "ATNBangla.bd", name: "ATN Bangla", group: "Entertainment", logo: "", url: "" },
    { id: "Banglavision.bd", name: "Banglavision", group: "Entertainment", logo: "", url: "" },
    { id: "DeeptoTV.bd", name: "Deepto TV", group: "Entertainment", logo: "", url: "" },
    { id: "NagorikTV.bd", name: "Nagorik TV", group: "Entertainment", logo: "", url: "" },
    { id: "MaasrangaTV.bd", name: "Maasranga TV", group: "Entertainment", logo: "", url: "" },
    { id: "DeshTV.bd", name: "Desh TV", group: "Entertainment", logo: "", url: "" },
    { id: "BoishakhiTV.bd", name: "Boishakhi TV", group: "Entertainment", logo: "", url: "" },
    { id: "EkusheyTV.bd", name: "Ekushey TV", group: "Entertainment", logo: "", url: "" },
    { id: "GaziTV.bd", name: "Gazi TV (Gtv)", group: "Sports", logo: "", url: "" },
    { id: "TSports.bd", name: "T Sports", group: "Sports", logo: "", url: "" },
    { id: "DurontoTV.bd", name: "Duronto TV", group: "Kids", logo: "", url: "" },
    { id: "MyTV.bd", name: "My TV", group: "Entertainment", logo: "", url: "" },
    { id: "SATV.bd", name: "SA TV", group: "Entertainment", logo: "", url: "" },
    { id: "AsianTV.bd", name: "Asian TV", group: "Entertainment", logo: "", url: "" },
    { id: "BijoyTV.bd", name: "Bijoy TV", group: "Entertainment", logo: "", url: "" },
    { id: "AnandaTV.bd", name: "Ananda TV", group: "Music", logo: "", url: "" },
    { id: "NexusTV.bd", name: "Nexus TV", group: "Documentary", logo: "", url: "" },
    { id: "GreenTV.bd", name: "Green TV", group: "General", logo: "", url: "" },
    { id: "GlobalTV.bd", name: "Global Television", group: "News", logo: "", url: "" },
    { id: "ChannelS.bd", name: "Channel S", group: "General", logo: "", url: "" }
  ];

  let favorites = loadJson(FAV_KEY, []);
  let customChannels = loadJson(CUSTOM_KEY, []);
  let channels = [];
  let currentIdx = 0;
  let hls = null;
  let osdTimer = null;

  const videoEl = document.getElementById("tvVideo");

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function loadJson(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  function showOsd() {
    $("#tvOsd").addClass("visible");
    clearTimeout(osdTimer);
    osdTimer = setTimeout(() => $("#tvOsd").removeClass("visible"), 3500);
  }

  function parseM3u(m3uText, logoMap) {
    const lines = m3uText.split(/\r?\n/);
    const parsed = [];
    let current = null;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      if (line.startsWith("#EXTINF:")) {
        const tvIdMatch = line.match(/tvg-id="([^"]*)"/i);
        const logoMatch = line.match(/tvg-logo="([^"]*)"/i);
        const groupMatch = line.match(/group-title="([^"]*)"/i);
        const namePart = line.split(",").pop()?.trim() || "BD Channel";
        const tvId = tvIdMatch?.[1] || "";

        current = {
          id: tvId || namePart,
          name: namePart,
          group: groupMatch?.[1] || "Bangladesh",
          logo: logoMatch?.[1] || logoMap[tvId] || "",
          url: ""
        };
      } else if (!line.startsWith("#") && current) {
        current.url = line;
        parsed.push(current);
        current = null;
      }
    }
    return parsed;
  }

  async function syncBangladeshiChannelsFromApi() {
    $("#sourceBadge").text("Syncing BD API...");

    try {
      const [m3uRes, logosRes, channelsRes] = await Promise.allSettled([
        fetch(BD_M3U_URL),
        fetch(BD_LOGOS_API),
        fetch(BD_CHANNELS_API)
      ]);

      const logoMap = {};
      if (logosRes.status === "fulfilled" && logosRes.value.ok) {
        const logos = await logosRes.value.json();
        logos.forEach((item) => {
          if (item.channel && item.url && !logoMap[item.channel]) {
            logoMap[item.channel] = item.url;
          }
        });
      }

      const categoryMap = {};
      if (channelsRes.status === "fulfilled" && channelsRes.value.ok) {
        const metaList = await channelsRes.value.json();
        metaList.forEach((ch) => {
          if (ch.country === "BD" && ch.id) {
            categoryMap[ch.id] = (ch.categories && ch.categories[0]) || "Bangladesh";
          }
        });
      }

      let apiChannels = [];
      if (m3uRes.status === "fulfilled" && m3uRes.value.ok) {
        const m3uText = await m3uRes.value.text();
        apiChannels = parseM3u(m3uText, logoMap).map((ch) => ({
          ...ch,
          group: categoryMap[ch.id] || ch.group || "Bangladesh"
        }));
      }

      if (apiChannels.length > 0) {
        channels = [...customChannels, ...apiChannels];
        $("#sourceBadge")
          .removeClass("bg-warning text-dark")
          .addClass("bg-success-subtle text-success")
          .text(`iptv-org BD (${apiChannels.length})`);
      } else {
        channels = [...customChannels, ...FALLBACK_BD_CHANNELS];
        $("#sourceBadge")
          .removeClass("bg-success-subtle text-success")
          .addClass("bg-warning text-dark")
          .text("BD Directory (Fallback)");
      }
    } catch (_) {
      channels = [...customChannels, ...FALLBACK_BD_CHANNELS];
      $("#sourceBadge")
        .removeClass("bg-success-subtle text-success")
        .addClass("bg-warning text-dark")
        .text("BD Directory (Offline)");
    }

    populateGroupFilter();
    renderChannelList();
    if (channels.length > 0) {
      loadChannel(0);
    }
  }

  function populateGroupFilter() {
    const current = $("#groupFilter").val();
    const groups = [...new Set(channels.map((c) => c.group).filter(Boolean))].sort();
    const $select = $("#groupFilter").empty();
    $select.append(`<option value="All">All BD Channels (${channels.length})</option>`);
    $select.append(`<option value="Favorites">★ Favorites</option>`);
    groups.forEach((g) => $select.append(`<option value="${escapeHtml(g)}">${escapeHtml(g)}</option>`));
    if (current && $select.find(`option[value="${current}"]`).length) {
      $select.val(current);
    }
  }

  function setStatus(text, cls = "bg-dark") {
    $("#streamStatusBadge")
      .removeClass("bg-dark bg-success bg-danger bg-warning text-dark bg-secondary")
      .addClass(cls)
      .text(text);
  }

  function applyHlsQualityMode(levels = []) {
    if (!hls) return;
    const mode = $("#qualitySelect").val();

    if (mode === "-1") {
      hls.currentLevel = -1;
      setStatus("LIVE AUTO", "bg-success");
      return;
    }

    if (Array.isArray(levels) && levels.length > 0) {
      const bestIdx = levels.reduce((best, lvl, i) => {
        const bestScore = (levels[best].height || 0) * 1e6 + (levels[best].bitrate || 0);
        const curScore = (lvl.height || 0) * 1e6 + (lvl.bitrate || 0);
        return curScore > bestScore ? i : best;
      }, 0);
      hls.currentLevel = bestIdx;
      const h = levels[bestIdx].height;
      setStatus(h ? `LIVE ${h}p` : "LIVE HD", "bg-success");
    }
  }

  function loadChannel(idx) {
    if (!channels.length) return;
    if (idx < 0) idx = channels.length - 1;
    if (idx >= channels.length) idx = 0;
    currentIdx = idx;

    const ch = channels[currentIdx];
    const numStr = `BD ${String(currentIdx + 1).padStart(2, "0")}`;

    $("#osdChNum").text(numStr);
    $("#osdChName").text(ch.name);
    $("#osdChGroup").text(ch.group || "Bangladesh");
    $("#infoTitle").text(`${numStr} • ${ch.name}`);
    $("#infoCount").text(`${ch.group || "Bangladesh"} • ${currentIdx + 1} / ${channels.length}`);
    $("#infoUrl").text(ch.url || "No public stream URL in API feed");
    $("#tvErrorOverlay").addClass("d-none").removeClass("d-flex");

    if (ch.logo) {
      $("#osdLogo").attr("src", ch.logo).attr("alt", ch.name).removeClass("d-none");
    } else {
      $("#osdLogo").addClass("d-none").attr("src", "");
    }

    updateFavButton();
    highlightActive();
    showOsd();

    if (hls) {
      hls.destroy();
      hls = null;
    }

    if (!ch.url) {
      setStatus("No Feed", "bg-secondary");
      $("#errorReason").text("This Bangladeshi channel has no public .m3u8 stream in the API feed. Use 'Add BD Stream' to supply one.");
      $("#tvErrorOverlay").removeClass("d-none").addClass("d-flex");
      return;
    }

    setStatus("Connecting...", "bg-warning text-dark");

    if (ch.url.toLowerCase().includes(".m3u8") && window.Hls && Hls.isSupported()) {
      hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        capLevelToPlayerSize: false,
        startLevel: -1,
        maxBufferLength: 30,
        maxMaxBufferLength: 60
      });
      hls.loadSource(ch.url);
      hls.attachMedia(videoEl);

      hls.on(Hls.Events.MANIFEST_PARSED, function (_, data) {
        applyHlsQualityMode(data.levels || []);
        videoEl.play().catch(() => {});
      });

      hls.on(Hls.Events.ERROR, function (_, data) {
        if (data.fatal) {
          setStatus("Offline", "bg-danger");
          $("#errorReason").text("HLS stream failed (CORS, geo-block, or offline).");
          $("#tvErrorOverlay").removeClass("d-none").addClass("d-flex");
        }
      });
    } else {
      videoEl.src = ch.url;
      videoEl.play()
        .then(() => setStatus("LIVE HD", "bg-success"))
        .catch(() => {
          setStatus("Blocked", "bg-danger");
          $("#errorReason").text("Browser could not play this stream directly.");
          $("#tvErrorOverlay").removeClass("d-none").addClass("d-flex");
        });
    }
  }

  function renderChannelList() {
    const query = $("#channelSearch").val().trim().toLowerCase();
    const group = $("#groupFilter").val();
    const $list = $("#channelList").empty();

    const list = channels.filter((ch, i) => {
      const matchGroup =
        group === "All" ||
        (group === "Favorites" && favorites.includes(ch.id)) ||
        ch.group === group;
      const matchQuery =
        !query ||
        ch.name.toLowerCase().includes(query) ||
        (ch.group || "").toLowerCase().includes(query) ||
        String(i + 1).includes(query);
      return matchGroup && matchQuery;
    });

    if (!list.length) {
      $list.append(`<div class="p-3 text-center text-secondary small">No BD channels match</div>`);
      return;
    }

    list.forEach((ch) => {
      const realIndex = channels.indexOf(ch);
      const isActive = realIndex === currentIdx;
      const isFav = favorites.includes(ch.id);

      const $item = $(`
        <button type="button" class="list-group-item list-group-item-action channel-item d-flex align-items-center justify-content-between gap-2 py-2 px-2 ${isActive ? "active" : ""}" data-idx="${realIndex}">
          <div class="d-flex align-items-center gap-2 text-truncate">
            <span class="badge bg-secondary">${String(realIndex + 1).padStart(2, "0")}</span>
            <div class="text-truncate text-start">
              <div class="small fw-semibold text-truncate">${escapeHtml(ch.name)}</div>
              <div class="text-secondary" style="font-size: 0.7rem;">
                ${escapeHtml(ch.group || "Bangladesh")}${ch.url ? "" : " • No URL"}
              </div>
            </div>
          </div>
          ${isFav ? '<i class="bi bi-star-fill text-warning small" aria-hidden="true"></i>' : ""}
        </button>
      `);
      $list.append($item);
    });
  }

  function highlightActive() {
    $(".channel-item").removeClass("active");
    const $el = $(`.channel-item[data-idx="${currentIdx}"]`).addClass("active");
    if ($el.length) $el[0].scrollIntoView({ block: "nearest" });
  }

  function updateFavButton() {
    const ch = channels[currentIdx];
    const isFav = ch && favorites.includes(ch.id);
    $("#favBtn")
      .toggleClass("btn-warning text-dark", isFav)
      .toggleClass("btn-outline-secondary", !isFav)
      .html(`<i class="bi ${isFav ? "bi-star-fill" : "bi-star"}" aria-hidden="true"></i>`);
  }

  // Events
  $("#channelList").on("click", ".channel-item", function () {
    loadChannel(Number($(this).data("idx")));
  });

  $("#channelSearch, #groupFilter").on("input change", renderChannelList);
  $("#reloadApiBtn").on("click", syncBangladeshiChannelsFromApi);
  $("#prevChBtn").on("click", () => loadChannel(currentIdx - 1));
  $("#nextChBtn, #nextErrorBtn").on("click", () => loadChannel(currentIdx + 1));
  $("#retryBtn").on("click", () => loadChannel(currentIdx));

  $("#qualitySelect").on("change", function () {
    applyHlsQualityMode(hls?.levels || []);
  });

  $("#playPauseBtn").on("click", function () {
    if (videoEl.paused) {
      videoEl.play().catch(() => {});
      $(this).html('<i class="bi bi-pause-fill" aria-hidden="true"></i>');
    } else {
      videoEl.pause();
      $(this).html('<i class="bi bi-play-fill" aria-hidden="true"></i>');
    }
  });

  $("#muteBtn").on("click", function () {
    videoEl.muted = !videoEl.muted;
    $(this).html(videoEl.muted ? '<i class="bi bi-volume-mute-fill text-danger" aria-hidden="true"></i>' : '<i class="bi bi-volume-up-fill" aria-hidden="true"></i>');
  });

  $("#volumeSlider").on("input change", function () {
    videoEl.volume = Number($(this).val());
    videoEl.muted = videoEl.volume === 0;
  });

  $("#fullscreenBtn").on("click", function () {
    if (!document.fullscreenElement) videoEl.requestFullscreen?.();
    else document.exitFullscreen?.();
  });

  $("#favBtn").on("click", function () {
    const ch = channels[currentIdx];
    if (!ch) return;
    favorites = favorites.includes(ch.id)
      ? favorites.filter((id) => id !== ch.id)
      : [...favorites, ch.id];
    saveJson(FAV_KEY, favorites);
    updateFavButton();
    renderChannelList();
  });

  $("#customStreamForm").on("submit", function (e) {
    e.preventDefault();
    const item = {
      id: `custom-${Date.now()}`,
      name: $("#customName").val().trim(),
      group: $("#customGroup").val().trim() || "Custom BD",
      logo: "",
      url: $("#customUrl").val().trim()
    };
    customChannels.unshift(item);
    saveJson(CUSTOM_KEY, customChannels);
    channels.unshift(item);
    populateGroupFilter();
    renderChannelList();
    loadChannel(0);
    bootstrap.Modal.getInstance(document.getElementById("customStreamModal"))?.hide();
    this.reset();
  });

  videoEl.volume = Number($("#volumeSlider").val());
  syncBangladeshiChannelsFromApi();
});
