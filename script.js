// ===== Navigation =====
document.querySelectorAll(".nav-link").forEach(link => {
  link.addEventListener("click", (e) => {
    e.preventDefault();
    const view = link.dataset.view;

    document.querySelectorAll(".nav-link").forEach(l => l.classList.remove("active"));
    link.classList.add("active");

    // Remove active from all views (no hidden class used on views)
    document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
    document.getElementById(`view-${view}`).classList.add("active");

    if (view === "history") loadHistory();
  });
});

// ===== Search Form =====
document.getElementById("searchForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const city = document.getElementById("cityInput").value.trim();
  if (city) getWeather(city);
});

// ===== Get Current Weather (via backend proxy — API key hidden) =====
async function getWeather(city) {
  showLoading(true);
  hideError();

  try {
    const res = await fetch(`api.php?action=weather&city=${encodeURIComponent(city)}`);
    const data = await res.json();

    if (data.cod != 200) {
      showError("City not found. Please check the name and try again.");
      showLoading(false);
      return;
    }

    renderCurrentWeather(data);
    await getForecast(city);

    // Save city & history to DB
    await fetch("api.php?action=save", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ city: data.name })
    });

    loadSaved();

  } catch (err) {
    showError("Something went wrong. Please try again.");
  }

  showLoading(false);
}

// ===== Render Current Weather =====
function renderCurrentWeather(data) {
  document.getElementById("cityName").textContent = `${data.name}, ${data.sys.country}`;

  const desc = data.weather[0].description;
  const main = data.weather[0].main.toLowerCase();
  const descEl = document.getElementById("weatherDesc");
  descEl.textContent = desc;
  descEl.className = `weather-desc ${getConditionClass(main)}`;

  document.getElementById("tempDisplay").textContent = `${Math.round(data.main.temp)}°C`;
  document.getElementById("feelsLike").textContent   = `Feels like ${Math.round(data.main.feels_like)}°C`;
  document.getElementById("humidity").textContent    = `${data.main.humidity}%`;
  document.getElementById("wind").textContent        = `${data.wind.speed} m/s`;
  document.getElementById("minmax").textContent      =
    `${Math.round(data.main.temp_min)}° / ${Math.round(data.main.temp_max)}°`;

  const iconCode = data.weather[0].icon;
  const iconEl   = document.getElementById("weatherIcon");
  iconEl.src = `http://openweathermap.org/img/wn/${iconCode}@2x.png`;
  iconEl.alt = desc;

  document.getElementById("currentWeather").classList.remove("hidden");
}

// ===== Get 5-Day Forecast (via backend proxy) =====
async function getForecast(city) {
  try {
    const res  = await fetch(`api.php?action=forecast&city=${encodeURIComponent(city)}`);
    const data = await res.json();

    if (data.cod != 200 && data.cod != "200") return;

    // Pick one entry per day (every 8th 3-hour slot ≈ 24 hrs)
    const days = [];
    for (let i = 0; i < data.list.length; i += 8) {
      days.push(data.list[i]);
    }

    renderForecastTable(days);
    renderForecastCards(days);

    document.getElementById("forecastSection").classList.remove("hidden");
  } catch (err) {
    console.error("Forecast error:", err);
  }
}

// ===== Render Forecast Table =====
function renderForecastTable(days) {
  const tbody = document.getElementById("forecastBody");
  tbody.innerHTML = days.map(day => `
    <tr>
      <td>${day.dt_txt.split(" ")[0]}</td>
      <td><img src="http://openweathermap.org/img/wn/${day.weather[0].icon}.png" alt="${day.weather[0].description}"></td>
      <td class="${getConditionClass(day.weather[0].main.toLowerCase())}">${day.weather[0].description}</td>
      <td>${Math.round(day.main.temp)}°C</td>
      <td>${day.main.humidity}%</td>
    </tr>
  `).join("");
}

// ===== Render Forecast Cards (Flexbox) =====
function renderForecastCards(days) {
  const container = document.getElementById("forecastCards");
  container.innerHTML = days.map(day => `
    <div class="forecast-card">
      <div class="fc-date">${day.dt_txt.split(" ")[0]}</div>
      <img src="http://openweathermap.org/img/wn/${day.weather[0].icon}@2x.png" alt="${day.weather[0].description}">
      <div class="fc-temp">${Math.round(day.main.temp)}°C</div>
      <div class="fc-desc">${day.weather[0].description}</div>
    </div>
  `).join("");
}

// ===== Load Saved Cities =====
async function loadSaved() {
  try {
    const res  = await fetch("api.php?action=getSaved");
    if (!res.ok) return;
    const data = await res.json();
    if (!Array.isArray(data)) return;

    const list    = document.getElementById("savedCities");
    const noSaved = document.getElementById("noSaved");

    if (!data.length) {
      noSaved.style.display = "block";
      list.innerHTML = "";
      return;
    }

    noSaved.style.display = "none";
    list.innerHTML = "";

    data.forEach(city => {
      const li = document.createElement("li");
      li.textContent = city.name;
      li.addEventListener("click", () => {
        document.getElementById("cityInput").value = city.name;
        getWeather(city.name);
      });
      list.appendChild(li);
    });

  } catch (err) {
    console.error("Could not load saved cities:", err);
  }
}

// ===== Load History =====
async function loadHistory() {
  const list      = document.getElementById("historyList");
  const noHistory = document.getElementById("noHistory");

  // Show loading state
  list.innerHTML = "<li style='color:var(--text-muted);font-size:.9rem;padding:8px 0'>Loading...</li>";
  noHistory.style.display = "none";

  try {
    const res  = await fetch("api.php?action=getHistory");
    if (!res.ok) {
      list.innerHTML = "";
      noHistory.style.display = "block";
      return;
    }
    const data = await res.json();
    if (!Array.isArray(data)) {
      list.innerHTML = "";
      noHistory.style.display = "block";
      return;
    }

    if (!data.length) {
      list.innerHTML = "";
      noHistory.style.display = "block";
      return;
    }

    noHistory.style.display = "none";
    list.innerHTML = data.map(item => `
      <li>
        <span class="history-city">${escapeHtml(item.name)}</span>
        <span class="history-date">${formatDate(item.searched_at)}</span>
      </li>
    `).join("");

    // Click on history item to search again
    list.querySelectorAll("li").forEach((li, i) => {
      li.style.cursor = "pointer";
      li.addEventListener("click", () => {
        const cityName = data[i].name;
        // Switch to dashboard view
        document.querySelectorAll(".nav-link").forEach(l => l.classList.remove("active"));
        document.querySelector('[data-view="dashboard"]').classList.add("active");
        document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
        document.getElementById("view-dashboard").classList.add("active");
        // Search
        document.getElementById("cityInput").value = cityName;
        getWeather(cityName);
      });
    });

  } catch (err) {
    console.error("Could not load history:", err);
    list.innerHTML = "";
    noHistory.style.display = "block";
  }
}

// ===== Weather Condition CSS Class =====
function getConditionClass(main) {
  const map = {
    clear:        "condition-clear",
    clouds:       "condition-clouds",
    rain:         "condition-rain",
    drizzle:      "condition-rain",
    snow:         "condition-snow",
    thunderstorm: "condition-thunder"
  };
  return map[main] || "";
}

// ===== Helpers =====
function escapeHtml(str) {
  const d = document.createElement("div");
  d.textContent = str;
  return d.innerHTML;
}

function formatDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr.replace(" ", "T"));
  if (isNaN(d)) return dateStr;
  return d.toLocaleString("en-GB", {
    day:    "2-digit",
    month:  "short",
    year:   "numeric",
    hour:   "2-digit",
    minute: "2-digit"
  });
}

function showLoading(show) {
  document.getElementById("loadingSpinner").classList.toggle("hidden", !show);
}

function showError(msg) {
  const el = document.getElementById("errorMsg");
  el.textContent = msg;
  el.classList.remove("hidden");
  document.getElementById("currentWeather").classList.add("hidden");
  document.getElementById("forecastSection").classList.add("hidden");
}

function hideError() {
  document.getElementById("errorMsg").classList.add("hidden");
}

// ===== Init =====
loadSaved();