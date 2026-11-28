// GymTakip v6.1 — Mobil PWA Ana Uygulama (Sade Takip + Set-Set Antrenman)
(() => {
  const E = window.GymEngine;
  const STORAGE_KEY = 'gymtakip_data_v6';

  const $ = (id) => document.getElementById(id);
  const esc = (str) => String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  function createEmptyData() {
    const defaults = (window.DEFAULT_ROUTINE_MEALS || []).map((r) => ({ ...r, Id: E.newId() }));
    return {
      Profile: {
        OnboardingCompleted: true,
        GoalsEnabled: false,
        NutritionRoutineSetupDone: true,
        RoutineDefaultsInitializedV6: true,
        LastDailyRoutinePromptDate: '',
        Name: 'Sporcu',
        Age: 22,
        HeightCm: 178,
        CurrentWeightKg: 75,
        TargetWeightKg: 75,
        Gender: 'Erkek',
        GoalType: 'Form Koruma',
        ActivityLevel: 'Orta (Haftada 3-5 gün)',
        ExperienceLevel: 'Yeni Başlayan',
        TrainingLocation: 'Spor Salonu',
        AverageSleepHours: 7.5,
        LifeStory: '',
        FoodPreferences: '',
        Limitations: '',
        CustomPlanSummary: '',
        DailyCalorieGoal: 2500,
        DailyProteinGoal: 140,
        DailyCarbGoal: 280,
        DailyFatGoal: 75,
        DailyWaterGoalMl: 3000,
        WeeklyWorkoutGoal: 4
      },
      Workouts: [],
      Meals: [],
      WaterLogs: [],
      WeightHistory: [],
      CustomFoods: [],
      RoutineMeals: defaults
    };
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const fresh = createEmptyData();
        saveData(fresh);
        return fresh;
      }
      const parsed = JSON.parse(raw);
      const base = createEmptyData();
      const merged = {
        Profile: { ...base.Profile, ...(parsed.Profile || {}) },
        Workouts: Array.isArray(parsed.Workouts) ? parsed.Workouts : [],
        Meals: Array.isArray(parsed.Meals) ? parsed.Meals : [],
        WaterLogs: Array.isArray(parsed.WaterLogs) ? parsed.WaterLogs : [],
        WeightHistory: Array.isArray(parsed.WeightHistory) ? parsed.WeightHistory : [],
        CustomFoods: Array.isArray(parsed.CustomFoods) ? parsed.CustomFoods : [],
        RoutineMeals: (Array.isArray(parsed.RoutineMeals) && (parsed.RoutineMeals.length > 0 || parsed.Profile?.RoutinesCustomized))
          ? parsed.RoutineMeals
          : base.RoutineMeals
      };
      // Eski kullanıcıda GoalsEnabled açık değilse kapalı kalsın, her açılış pop-up'ı hiç gelmesin
      merged.Profile.OnboardingCompleted = true;
      for (const cf of merged.CustomFoods) {
        cf.IsCustom = true;
        if (!cf.Category) cf.Category = 'Favorilerim';
        if (!cf.BaseAmount || cf.BaseAmount <= 0) cf.BaseAmount = 1;
      }
      return merged;
    } catch {
      return createEmptyData();
    }
  }

  function saveData(d) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(d));
    } catch (err) {
      showToast('Kayıt hatası: ' + err.message);
    }
  }

  const builtInPresets = E.toFoodPresets();
  let data = loadData();
  let activeTab = 'Dashboard';
  let nutritionDate = E.toIsoDate(new Date());
  let workoutDate = E.toIsoDate(new Date());
  const nowDt = new Date();
  let calYear = nowDt.getFullYear();
  let calMonth = nowDt.getMonth();
  let selectedCalDate = E.toIsoDate(nowDt);
  let selectedFoodCategory = 'Tümü';
  let extraInputMode = 'Library';
  let routineEditorOpen = false;
  let goalsPanelOpen = false;
  let reportPreviewOpen = false;
  let lastParsedMix = E.parseTurkishMeal('');
  let lastParsedRoutine = E.parseTurkishMeal('');
  let currentFilteredPresets = [];
  let toastTimer = null;

  function showToast(msg) {
    const box = $('ToastBox');
    box.textContent = msg;
    box.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => box.classList.add('hidden'), 2600);
  }

  function saveAndRefresh(msg) {
    saveData(data);
    refreshAll();
    if (msg) showToast(msg);
  }

  function switchTab(tab) {
    activeTab = tab;
    document.querySelectorAll('.tab-view').forEach((el) => el.classList.remove('active'));
    const view = $('view-' + tab);
    if (view) view.classList.add('active');
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (tab === 'Analytics') refreshAnalytics();
  }

  function renderFeedbackCards(container, items) {
    container.innerHTML = items.map((fb) => `
      <div class="fb-card ${esc(fb.severity)}">
        <div class="fb-title">[${esc(fb.category)}] ${esc(fb.title)}</div>
        <div class="fb-msg">${esc(fb.message)}</div>
      </div>
    `).join('');
  }

  // ==================== MACRO HERO DONUT RENDERER ====================
  function renderMacroHero(containerId, sum) {
    const el = $(containerId);
    if (!el) return;

    const pCal = (sum.proteinG || 0) * 4;
    const cCal = (sum.carbG || 0) * 4;
    const fCal = (sum.fatG || 0) * 9;
    const totalMacroCal = pCal + cCal + fCal;

    const pPct = totalMacroCal > 0 ? Math.round((pCal / totalMacroCal) * 100) : 0;
    const cPct = totalMacroCal > 0 ? Math.round((cCal / totalMacroCal) * 100) : 0;
    const fPct = totalMacroCal > 0 ? Math.max(0, 100 - pPct - cPct) : 0;

    const r = 46;
    const C = 2 * Math.PI * r; // ~289.027
    const pLen = totalMacroCal > 0 ? (pCal / totalMacroCal) * C : 0;
    const cLen = totalMacroCal > 0 ? (cCal / totalMacroCal) * C : 0;
    const fLen = totalMacroCal > 0 ? Math.max(0, C - pLen - cLen) : 0;

    const cOffset = -pLen;
    const fOffset = -(pLen + cLen);

    const segmentsSvg = totalMacroCal > 0
      ? `
        <circle cx="62" cy="62" r="${r}" fill="none" stroke="#38BDF8" stroke-width="11" stroke-dasharray="${pLen.toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="0" />
        <circle cx="62" cy="62" r="${r}" fill="none" stroke="#F59E0B" stroke-width="11" stroke-dasharray="${cLen.toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${cOffset.toFixed(2)}" />
        <circle cx="62" cy="62" r="${r}" fill="none" stroke="#F43F5E" stroke-width="11" stroke-dasharray="${fLen.toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${fOffset.toFixed(2)}" />
      `
      : '';

    el.innerHTML = `
      <div class="macro-hero">
        <div class="donut-wrap">
          <svg viewBox="0 0 124 124">
            <circle cx="62" cy="62" r="${r}" fill="none" stroke="#1E293B" stroke-width="11" />
            ${segmentsSvg}
          </svg>
          <div class="donut-center">
            <div class="donut-kcal">${sum.calories}</div>
            <div class="donut-lbl">kcal</div>
          </div>
        </div>
        <div class="macro-stack">
          <div class="macro-pill">
            <span class="macro-pill-left">💪 Protein</span>
            <span class="macro-pill-right">
              <span class="macro-pill-val c-blue">${sum.proteinG} g</span>
              <span class="macro-pill-pct">%${pPct}</span>
            </span>
          </div>
          <div class="macro-pill p-carb">
            <span class="macro-pill-left">🌾 Karb</span>
            <span class="macro-pill-right">
              <span class="macro-pill-val c-amber">${sum.carbG} g</span>
              <span class="macro-pill-pct">%${cPct}</span>
            </span>
          </div>
          <div class="macro-pill p-fat">
            <span class="macro-pill-left">🥑 Yağ</span>
            <span class="macro-pill-right">
              <span class="macro-pill-val c-rose">${sum.fatG} g</span>
              <span class="macro-pill-pct">%${fPct}</span>
            </span>
          </div>
        </div>
      </div>
      <div class="ratio-strip">
        <div class="ratio-seg-p" style="width:${pPct}%"></div>
        <div class="ratio-seg-c" style="width:${cPct}%"></div>
        <div class="ratio-seg-f" style="width:${fPct}%"></div>
      </div>
    `;
  }

  // ==================== 1. DASHBOARD ====================
  function refreshDashboard() {
    const today = E.toIsoDate(new Date());
    const sum = E.getDailySummary(data, today);
    const weeklyCount = E.getWeeklyWorkoutCount(data, today);
    const weeklyOffs = E.getWeeklyRestDayCount(data, today);
    const streak = E.getActiveStreakDays(data, today);
    const p = data.Profile;

    $('TopUserSubtitle').textContent = p.GoalsEnabled ? `${p.Name || 'Sporcu'} • Hedef Modu` : `${p.Name || 'Sporcu'} • Sade Takip`;
    $('DashGreetingText').textContent = p.Name && p.Name !== 'Sporcu' ? `Merhaba, ${p.Name}!` : 'Merhaba!';
    $('DashDateText').textContent = E.formatTurkishDate(today);

    renderMacroHero('DashMacroHero', sum);
    $('DashWaterChipVal').textContent = sum.waterMl;

    $('KpiWorkoutVal').textContent = `${weeklyCount} gün`;
    $('KpiStreakSub').textContent = `${weeklyOffs} OFF • Seri: ${streak} gün`;

    const weights = [...data.WeightHistory].sort((a, b) => b.Date.localeCompare(a.Date));
    const latestW = weights.length > 0 ? weights[0].WeightKg : p.CurrentWeightKg;
    $('KpiWeightVal').textContent = `${latestW} kg`;
    $('KpiWeightSub').textContent = weights.length > 0 ? `Son ölçüm: ${weights[0].Date}` : 'Henüz tartı girilmedi';
    if (!$('DashQuickWeightBox').value && weights.length > 0) $('DashQuickWeightBox').value = latestW;

    renderFeedbackCards($('DashboardFeedbackPanel'), E.generateCoachFeedback(data, today));
  }

  // ==================== 2. FEEDBACK ====================
  function refreshFeedback() {
    const today = E.toIsoDate(new Date());
    const stats7 = E.getRecent7DayNutritionStats(data, today);
    const weekGym = E.getWeeklyWorkoutCount(data, today);
    const weekOff = E.getWeeklyRestDayCount(data, today);

    $('FbAvgCalVal').textContent = `${stats7.avgCal} kcal`;
    $('FbLoggedDaysSub').textContent = `${stats7.loggedDays} gün kayıtlı`;
    $('FbAvgProtVal').textContent = `${stats7.avgProt} g`;
    $('FbWeekGymVal').textContent = `${weekGym} gün`;
    $('FbWeekOffSub').textContent = `${weekOff} OFF günü`;

    renderFeedbackCards($('FbDetailedInsightsPanel'), E.generateCoachFeedback(data, today));

    const volumes = E.getWeeklyMuscleVolumes(data, today);
    $('FbMuscleVolumePanel').innerHTML = volumes.map((mv) => {
      const col = mv.severity === 'Good' ? '#22C55E' : mv.severity === 'Warning' ? '#F59E0B' : mv.severity === 'Danger' ? '#F43F5E' : '#38BDF8';
      const pct = Math.min(100, (mv.weeklySets / mv.targetMaxSets) * 100);
      return `
        <div class="bar-item">
          <div class="bar-lbl">
            <span>${esc(mv.muscleGroup)}</span>
            <strong style="color:${col}; font-size:11.5px;">${esc(mv.statusLabel)}</strong>
          </div>
          <div class="prog"><div class="prog-fill" style="width:${pct}%; background:${col};"></div></div>
        </div>
      `;
    }).join('');

    const targets = E.getNextExerciseTargets(data);
    $('FbNextTargetsList').innerHTML = targets.length === 0
      ? '<p class="muted small">Antrenman kaydettikçe burada geçmiş ağırlıklarını göreceksin.</p>'
      : targets.map((t) => `
        <div class="row-card">
          <div class="row-card-main">
            <div class="row-card-title">${esc(t.exerciseName)} <span class="muted small">[${esc(t.muscleGroup)}]</span></div>
            <div class="row-card-sub">Son: ${esc(t.lastPerformance)} • PR: ${t.prWeightKg} kg</div>
            <div class="row-card-macros">${esc(t.trendTag)} → ${esc(t.nextGoalText)}</div>
          </div>
        </div>
      `).join('');
  }

  // ==================== 3. NUTRITION ====================
  function switchExtraMode(mode) {
    extraInputMode = mode;
    $('ExtraLibraryPanel').classList.toggle('hidden', mode !== 'Library');
    $('ExtraMixPanel').classList.toggle('hidden', mode !== 'Mix');
    $('ExtraManualPanel').classList.toggle('hidden', mode !== 'Manual');
    $('ExtraTabLibraryBtn').classList.toggle('active', mode === 'Library');
    $('ExtraTabMixBtn').classList.toggle('active', mode === 'Mix');
    $('ExtraTabManualBtn').classList.toggle('active', mode === 'Manual');
  }

  function renderQuickRoutineButtons() {
    const panel = $('QuickRoutineButtonsPanel');
    if (data.RoutineMeals.length === 0) {
      panel.innerHTML = '<p class="muted small">Henüz rutin öğün yok. Sağ üstteki Düzenle tuşuyla ekleyebilirsin.</p>';
      return;
    }

    const dayMeals = data.Meals.filter((m) => m.Date === nutritionDate);
    panel.innerHTML = '';

    for (const rm of data.RoutineMeals) {
      const lower = (rm.Name || '').toLocaleLowerCase('tr-TR');
      const icon = lower.includes('yulaf') ? '🥣'
        : lower.includes('tavuk') ? '🍗'
        : lower.includes('waspco') || lower.includes('bar') ? '🍫'
        : lower.includes('tantuni') ? '🥙'
        : lower.includes('kahve') || lower.includes('mocha') ? '☕'
        : rm.MealType === 'Kahvaltı' ? '🥣' : rm.MealType === 'Öğle' ? '🥙' : rm.MealType === 'Akşam' ? '🍗' : '🍽️';

      const bg = rm.MealType === 'Kahvaltı' ? '#15803D'
        : rm.MealType === 'Öğle' ? '#B45309'
        : rm.MealType === 'Akşam' ? '#0369A1'
        : '#6D28D9';

      const count = dayMeals.filter((m) => (m.FoodName || '').toLocaleLowerCase('tr-TR') === (rm.Name || '').toLocaleLowerCase('tr-TR')).length;
      const badge = count > 0 ? ` ✓ (${count}x)` : '';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'routine-btn' + (count > 0 ? ' done' : '');
      btn.style.background = bg;
      btn.innerHTML = `
        <span class="routine-btn-title">${icon} ${esc(rm.Name)}${esc(badge)}</span>
        <span class="routine-btn-sub">${rm.Calories} kcal • ${rm.ProteinG}g P • ${rm.FatG}g Y</span>
      `;
      btn.addEventListener('click', () => {
        data.Meals.push({
          Id: E.newId(),
          Date: nutritionDate,
          MealType: rm.MealType,
          FoodName: rm.Name,
          PortionNote: rm.PortionNote || rm.RawIngredientsText,
          Calories: rm.Calories,
          ProteinG: rm.ProteinG,
          CarbG: rm.CarbG,
          FatG: rm.FatG
        });
        saveAndRefresh(`✅ ${rm.Name} (${rm.Calories} kcal, ${rm.ProteinG}g P) eklendi!`);
      });
      panel.appendChild(btn);
    }

    $('RoutineSetupList').innerHTML = data.RoutineMeals.map((rm) => `
      <div class="row-card">
        <div class="row-card-main">
          <div class="row-card-title">${esc(rm.MealType)} • ${esc(rm.Name)}</div>
          <div class="row-card-sub">${esc(rm.PortionNote)}</div>
          <div class="row-card-macros">${rm.Calories} kcal • P:${rm.ProteinG}g K:${rm.CarbG}g Y:${rm.FatG}g</div>
        </div>
        <button class="btn btn-danger btn-sm" data-del-routine="${esc(rm.Id)}" type="button">Sil</button>
      </div>
    `).join('');

    $('RoutineSetupList').querySelectorAll('[data-del-routine]').forEach((b) => {
      b.addEventListener('click', () => {
        data.RoutineMeals = data.RoutineMeals.filter((r) => r.Id !== b.dataset.delRoutine);
        data.Profile.RoutinesCustomized = true;
        saveAndRefresh('Rutin öğün silindi.');
      });
    });
  }

  function renderQuickFoodResults(rawQuery) {
    const box = $('FoodQuickResults');
    const q = rawQuery.trim();
    if (!q) {
      box.classList.add('hidden');
      box.innerHTML = '';
      return;
    }
    box.classList.remove('hidden');

    if (currentFilteredPresets.length === 0) {
      box.innerHTML = `<button id="QuickGoManualFromSearch" class="btn btn-sec btn-full" type="button">✍️ "${esc(q)}" listede yok — Manuel olarak ekle</button>`;
      const btn = $('QuickGoManualFromSearch');
      if (btn) {
        btn.addEventListener('click', () => {
          $('MealFoodBox').value = q;
          $('MealPortionBox').value = '1 porsiyon';
          switchExtraMode('Manual');
        });
      }
      return;
    }

    const selIdx = parseInt($('FoodPresetCombo').value, 10);
    const top = currentFilteredPresets.slice(0, 6);
    box.innerHTML = top.map((f, idx) => `
      <button class="qr-item${idx === selIdx ? ' selected' : ''}" data-qr-idx="${idx}" type="button">
        <span class="qr-name">${esc(f.Name)}</span>
        <span class="qr-macros">${f.Calories} kcal • ${f.ProteinG}g P</span>
      </button>
    `).join('');

    box.querySelectorAll('[data-qr-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        $('FoodPresetCombo').selectedIndex = parseInt(btn.dataset.qrIdx, 10);
        applySelectedPresetDefaults();
        renderQuickFoodResults(rawQuery);
      });
    });
  }

  function refreshFoodPresetList() {
    const rawQ = $('FoodSearchBox').value;
    const q = E.foldTurkish(rawQ);
    currentFilteredPresets = [...data.CustomFoods, ...builtInPresets].filter((f) => {
      if (selectedFoodCategory !== 'Tümü' && (f.Category || '').toLocaleLowerCase('tr-TR') !== selectedFoodCategory.toLocaleLowerCase('tr-TR')) {
        return false;
      }
      if (!q) return true;
      return E.foldTurkish(f.Name).includes(q)
        || E.foldTurkish(f.Category).includes(q)
        || E.foldTurkish(f.SearchKeywords || '').includes(q);
    });

    const combo = $('FoodPresetCombo');
    const prevName = combo.value;
    combo.innerHTML = currentFilteredPresets.map((f, idx) =>
      `<option value="${idx}">${esc(f.Name)} (${f.BaseAmount} ${esc(f.UnitLabel)} • ${f.Calories} kcal, ${f.ProteinG}g P)</option>`
    ).join('');

    if (currentFilteredPresets.length > 0) {
      const prevIdx = Number(prevName);
      combo.selectedIndex = (!Number.isNaN(prevIdx) && prevIdx < currentFilteredPresets.length) ? prevIdx : 0;
      applySelectedPresetDefaults();
    } else {
      $('PresetPreviewText').textContent = 'Aramana uygun besin bulunamadı.';
      $('DeleteCustomFoodBtn').classList.add('hidden');
    }
    renderQuickFoodResults(rawQ);
  }

  function getSelectedPreset() {
    const idx = parseInt($('FoodPresetCombo').value, 10);
    if (Number.isNaN(idx) || idx < 0 || idx >= currentFilteredPresets.length) return null;
    return currentFilteredPresets[idx];
  }

  function applySelectedPresetDefaults() {
    const p = getSelectedPreset();
    if (!p) return;
    $('PresetUnitLabel').textContent = `Miktar (${p.UnitLabel})`;
    $('PresetAmountBox').value = p.BaseAmount;
    $('DeleteCustomFoodBtn').classList.toggle('hidden', !p.IsCustom);
    updatePresetPreview();
  }

  function computePresetValues() {
    const p = getSelectedPreset();
    if (!p) return null;
    let amount = parseFloat($('PresetAmountBox').value);
    if (Number.isNaN(amount) || amount <= 0) amount = p.BaseAmount;
    const factor = amount / Math.max(0.01, p.BaseAmount);
    return {
      preset: p,
      amount,
      cal: Math.round(p.Calories * factor),
      prot: E.round1(p.ProteinG * factor),
      carb: E.round1(p.CarbG * factor),
      fat: E.round1(p.FatG * factor),
      portion: `${Number(amount.toFixed(2))} ${p.UnitLabel}`
    };
  }

  function updatePresetPreview() {
    const v = computePresetValues();
    if (!v) {
      $('PresetPreviewText').textContent = 'Aramana uygun besin bulunamadı.';
      return;
    }
    $('PresetPreviewText').textContent = `Otomatik Hesap (${v.preset.Name} • ${v.portion}): ${v.cal} kcal | P: ${v.prot}g • K: ${v.carb}g • Y: ${v.fat}g`;
  }

  function updateSmartMixPreview() {
    const raw = $('SmartMixInputBox').value;
    lastParsedMix = E.parseTurkishMeal(raw, window.FOOD_DATABASE, data.CustomFoods);
    $('ParsedMixList').innerHTML = lastParsedMix.items.map((it) => `
      <div class="row-card">
        <div class="row-card-main">
          <div class="row-card-title">${esc(it.foodName)} <span class="muted small">(${esc(it.quantityText)} ≈ ${it.estimatedGrams} g)</span></div>
          <div class="row-card-macros">${it.calories} kcal • P:${it.proteinG}g K:${it.carbG}g Y:${it.fatG}g</div>
        </div>
      </div>
    `).join('');

    if (lastParsedMix.items.length === 0) {
      $('SmartMixTotalText').textContent = 'Yukarıya yazınca toplam kalori ve makrolar görünür.';
      $('SmartMixFeedbackText').classList.add('hidden');
    } else {
      $('SmartMixTotalText').textContent = `TOPLAM (${lastParsedMix.items.length} malzeme): ${lastParsedMix.totalCalories} kcal | P: ${lastParsedMix.totalProteinG}g • K: ${lastParsedMix.totalCarbG}g • Y: ${lastParsedMix.totalFatG}g`;
      const sumBefore = E.getDailySummary(data, nutritionDate);
      const fb = E.evaluateMealFeedback(lastParsedMix.totalCalories, lastParsedMix.totalProteinG, lastParsedMix.totalCarbG, lastParsedMix.totalFatG, sumBefore, data.Profile);
      $('SmartMixFeedbackText').textContent = fb;
      $('SmartMixFeedbackText').classList.toggle('hidden', !fb);
    }

    if (lastParsedMix.unmatchedParts.length > 0) {
      $('SmartMixUnmatchedText').textContent = `⚠️ Tanınmayan: ${lastParsedMix.unmatchedParts.join(', ')} (Manuel sekmesinden ekleyebilirsin)`;
      $('SmartMixUnmatchedText').classList.remove('hidden');
    } else {
      $('SmartMixUnmatchedText').classList.add('hidden');
    }
  }

  function refreshNutrition() {
    $('NutDateLabel').textContent = E.formatTurkishDate(nutritionDate);
    const sum = E.getDailySummary(data, nutritionDate);

    renderMacroHero('NutMacroHero', sum);
    $('NutWaterVal').textContent = `${sum.waterMl} ml`;

    $('RoutineSetupPanel').classList.toggle('hidden', !routineEditorOpen);
    renderQuickRoutineButtons();
    updatePresetPreview();
    updateSmartMixPreview();

    const meals = data.Meals.filter((m) => m.Date === nutritionDate);
    $('MealsListHeaderText').textContent = `📋 Günün Öğünleri (${meals.length} kayıt)`;
    $('MealsListPanel').innerHTML = meals.length === 0
      ? '<p class="muted small">Bu güne henüz öğün eklenmedi.</p>'
      : meals.map((m) => `
        <div class="row-card">
          <div class="row-card-main">
            <div class="row-card-title">${esc(m.FoodName)} <span class="muted small">(${esc(m.MealType)})</span></div>
            <div class="row-card-sub">${esc(m.PortionNote || '')}</div>
            <div class="row-card-macros">${m.Calories} kcal • P:${m.ProteinG}g K:${m.CarbG}g Y:${m.FatG}g</div>
          </div>
          <button class="btn btn-danger btn-sm" data-del-meal="${esc(m.Id)}" type="button">Sil</button>
        </div>
      `).join('');

    $('MealsListPanel').querySelectorAll('[data-del-meal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        data.Meals = data.Meals.filter((m) => m.Id !== btn.dataset.delMeal);
        saveAndRefresh('Öğün silindi.');
      });
    });
  }

  function adjustWater(iso, delta) {
    let log = data.WaterLogs.find((w) => w.Date === iso);
    if (!log) {
      log = { Date: iso, AmountMl: 0 };
      data.WaterLogs.push(log);
    }
    log.AmountMl = Math.max(0, (log.AmountMl || 0) + delta);
    saveAndRefresh(`Su güncellendi: ${log.AmountMl} ml`);
  }

  // ==================== 4. WORKOUT (SET-BY-SET) ====================
  function getOrCreateWorkoutSession(iso, defaultTitle) {
    let s = data.Workouts.find((w) => w.Date === iso);
    if (!s) {
      s = {
        Id: E.newId(),
        Date: iso,
        Title: defaultTitle || 'İtiş Günü',
        IsRestDay: false,
        DurationMinutes: 60,
        EnergyRating: 4,
        Notes: '',
        Exercises: []
      };
      data.Workouts.push(s);
    }
    return s;
  }

  function renderWorkoutWeekStrip() {
    const { monday } = E.getWeekBounds(workoutDate);
    const dayNames = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
    const strip = $('WorkoutWeekStripGrid');
    strip.innerHTML = '';

    for (let i = 0; i < 7; i++) {
      const dt = new Date(monday);
      dt.setDate(monday.getDate() + i);
      const iso = E.toIsoDate(dt);
      const session = data.Workouts.find((w) => w.Date === iso);
      const selected = iso === workoutDate;

      let dotText = '•';
      let dotColor = '#64748B';
      if (session) {
        if (session.IsRestDay) { dotText = 'OFF'; dotColor = '#F59E0B'; }
        else if ((session.Exercises || []).length > 0) {
          dotText = session.Title.includes('Üst') ? 'Üst' : session.Title.includes('Çekiş') ? 'Çekiş' : 'İtiş';
          dotColor = '#22C55E';
        }
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'week-day-btn' + (selected ? ' selected' : '');
      btn.innerHTML = `
        <span class="wd-name">${dayNames[i]}</span>
        <span class="wd-num">${dt.getDate()}</span>
        <span class="wd-dot" style="color:${dotColor};">${esc(dotText)}</span>
      `;
      btn.addEventListener('click', () => {
        workoutDate = iso;
        refreshWorkout();
      });
      strip.appendChild(btn);
    }
  }

  function updateWorkoutHeaderLive(session) {
    if (!session) return;
    $('WorkoutSummaryText').textContent = `Toplam: ${E.calcSessionSets(session)} set • ${E.calcSessionVolume(session)} kg hacim`;
    const pushSets = (session.Exercises || []).filter((e) => ['Göğüs', 'Omuz', 'Arka Kol'].includes(e.MuscleGroup)).reduce((s, e) => s + E.getExerciseSetCount(e), 0);
    const pullSets = (session.Exercises || []).filter((e) => ['Sırt', 'Ön Kol'].includes(e.MuscleGroup)).reduce((s, e) => s + E.getExerciseSetCount(e), 0);
    $('WorkoutLiveFeedbackText').textContent = `Seans Özeti: ${pushSets} set İtiş • ${pullSets} set Çekiş • Toplam Hacim ${E.calcSessionVolume(session)} kg`;
  }

  function refreshWorkout() {
    $('WorkoutDateLabel').textContent = E.formatTurkishDate(workoutDate);
    renderWorkoutWeekStrip();

    const weights = [...data.WeightHistory].sort((a, b) => b.Date.localeCompare(a.Date));
    const latestW = weights.length > 0 ? weights[0].WeightKg : data.Profile.CurrentWeightKg;
    if (!$('WorkoutQuickWeightBox').value && weights.length > 0) $('WorkoutQuickWeightBox').value = latestW;

    const session = data.Workouts.find((w) => w.Date === workoutDate);
    const isRest = Boolean(session && session.IsRestDay);
    $('RestDayBanner').classList.toggle('hidden', !isRest);
    $('WorkoutExercisesCard').classList.toggle('hidden', isRest);

    if (session) {
      $('WorkoutTitleBox').value = session.Title || 'Antrenman';
      $('WorkoutDurationBox').value = session.DurationMinutes ?? 60;
      $('WorkoutEnergyCombo').value = String(E.clamp(session.EnergyRating || 4, 1, 5));
      $('WorkoutNotesBox').value = session.Notes || '';
      updateWorkoutHeaderLive(session);

      const exList = $('WorkoutExercisesList');
      if ((session.Exercises || []).length === 0) {
        exList.innerHTML = '<p class="muted small">Yukarıdan tek tıkla İtiş / Çekiş / Üst Vücut veya ekstra hareket ekle.</p>';
      } else {
        exList.innerHTML = session.Exercises.map((ex) => {
          const sets = E.ensureSetEntries(ex);
          const rowsHtml = sets.map((s, sIdx) => `
            <div class="set-row" data-set-idx="${sIdx}">
              <span class="set-num">Set ${sIdx + 1}</span>
              <div class="set-inp-wrap">
                <input type="number" step="0.5" inputmode="decimal" data-set-field="weightKg" value="${E.round1(s.weightKg)}" />
                <span class="set-unit">kg</span>
              </div>
              <span class="set-x">×</span>
              <div class="set-inp-wrap">
                <input type="number" inputmode="numeric" data-set-field="reps" value="${s.reps}" />
                <span class="set-unit">tek</span>
              </div>
              <button class="btn btn-sec btn-xs" data-set-delta="-2.5" type="button">-2.5</button>
              <button class="btn btn-sec btn-xs" data-set-delta="2.5" type="button">+2.5</button>
              <button class="btn btn-danger btn-xs" data-set-del="${sIdx}" type="button">✕</button>
            </div>
          `).join('');

          return `
            <div class="ex-card" data-ex-id="${esc(ex.Id)}">
              <div class="card-head" style="margin-bottom:4px;">
                <div>
                  <div class="row-card-title">${esc(ex.ExerciseName)} <span class="muted small">[${esc(ex.MuscleGroup)}]</span></div>
                  <div class="row-card-sub ex-meta-line">${sets.length} set • Max ${E.getExerciseMaxWeight(ex)} kg • Hacim: ${E.calcExerciseVolume(ex)} kg</div>
                </div>
                <button class="btn btn-danger btn-xs" data-del-ex="${esc(ex.Id)}" type="button">Sil</button>
              </div>
              <div class="sets-list">${rowsHtml}</div>
              <button class="btn btn-sec btn-sm btn-full" data-add-set="${esc(ex.Id)}" type="button" style="margin-top:8px;">+ Set Ekle</button>
            </div>
          `;
        }).join('');

        exList.querySelectorAll('.ex-card').forEach((card) => {
          const exId = card.dataset.exId;
          const exObj = session.Exercises.find((e) => e.Id === exId);
          if (!exObj) return;
          const sets = E.ensureSetEntries(exObj);
          const metaEl = card.querySelector('.ex-meta-line');

          card.querySelectorAll('.set-row').forEach((row) => {
            const sIdx = parseInt(row.dataset.setIdx, 10);
            const setItem = sets[sIdx];
            if (!setItem) return;

            row.querySelectorAll('input[data-set-field]').forEach((inp) => {
              inp.addEventListener('change', () => {
                const field = inp.dataset.setField;
                const val = parseFloat(String(inp.value).replace(',', '.'));
                if (!Number.isNaN(val) && val >= 0) {
                  setItem[field] = field === 'weightKg' ? E.round1(val) : Math.max(1, Math.round(val));
                }
                E.syncExerciseFromSets(exObj);
                saveData(data);
                if (metaEl) metaEl.textContent = `${sets.length} set • Max ${E.getExerciseMaxWeight(exObj)} kg • Hacim: ${E.calcExerciseVolume(exObj)} kg`;
                updateWorkoutHeaderLive(session);
                refreshDashboard();
                refreshFeedback();
              });
            });

            row.querySelectorAll('[data-set-delta]').forEach((btn) => {
              btn.addEventListener('click', () => {
                const delta = parseFloat(btn.dataset.setDelta);
                setItem.weightKg = Math.max(0, E.round1((Number(setItem.weightKg) || 0) + delta));
                E.syncExerciseFromSets(exObj);
                saveAndRefresh(`${exObj.ExerciseName} Set ${sIdx + 1}: ${setItem.weightKg} kg`);
              });
            });

            const delSetBtn = row.querySelector('[data-set-del]');
            if (delSetBtn) {
              delSetBtn.addEventListener('click', () => {
                if (sets.length <= 1) {
                  session.Exercises = session.Exercises.filter((e) => e.Id !== exId);
                  saveAndRefresh(`${exObj.ExerciseName} silindi.`);
                } else {
                  sets.splice(sIdx, 1);
                  E.syncExerciseFromSets(exObj);
                  saveAndRefresh(`Set ${sIdx + 1} silindi.`);
                }
              });
            }
          });

          const addSetBtn = card.querySelector('[data-add-set]');
          if (addSetBtn) {
            addSetBtn.addEventListener('click', () => {
              const lastSet = sets[sets.length - 1] || { weightKg: 0, reps: 10 };
              sets.push({ weightKg: E.round1(lastSet.weightKg), reps: Math.max(1, Number(lastSet.reps) || 10) });
              E.syncExerciseFromSets(exObj);
              saveAndRefresh(`${exObj.ExerciseName} • Set ${sets.length} eklendi.`);
            });
          }

          const delExBtn = card.querySelector('[data-del-ex]');
          if (delExBtn) {
            delExBtn.addEventListener('click', () => {
              session.Exercises = session.Exercises.filter((e) => e.Id !== exId);
              saveAndRefresh('Hareket silindi.');
            });
          }
        });
      }
    } else {
      $('WorkoutTitleBox').value = 'İtiş Günü';
      $('WorkoutDurationBox').value = 60;
      $('WorkoutEnergyCombo').value = '4';
      $('WorkoutNotesBox').value = '';
      $('WorkoutSummaryText').textContent = 'Toplam: 0 set • 0 kg hacim';
      $('WorkoutExercisesList').innerHTML = '<p class="muted small">Bu gün için henüz kayıt yok. Yukarıdaki İtiş / Çekiş / Üst Vücut veya OFF butonlarından birine bas.</p>';
      $('WorkoutLiveFeedbackText').textContent = '';
    }
    updateExerciseHint();
  }

  function updateExerciseHint() {
    const custom = $('CustomExerciseNameInput').value.trim();
    const name = custom || $('ExerciseNameSelect').value;
    const preset = (window.EXERCISE_PRESETS || []).find((e) => e.name.toLocaleLowerCase('tr-TR') === (name || '').toLocaleLowerCase('tr-TR'));
    if (preset) $('MuscleGroupCombo').value = preset.muscleGroup;

    const { lastLog, lastDate, prWeight } = E.getLastExercisePerformance(data, name);
    if (lastLog) {
      $('ExerciseHintText').textContent = `Son: ${E.formatExerciseSetsSummary(lastLog)} (PR: ${prWeight}kg • ${lastDate})`;
    } else {
      $('ExerciseHintText').textContent = '';
    }
  }

  // ==================== 5. CALENDAR & ANALYTICS ====================
  function buildSvgLineChart(points, colorHex, emptyMsg) {
    if (!points || points.length === 0) {
      return `<div style="height:170px;display:flex;align-items:center;justify-content:center;color:#94A3B8;font-size:12.5px;">${esc(emptyMsg)}</div>`;
    }
    const W = 360, H = 170, padL = 38, padR = 14, padT = 16, padB = 28;
    const vals = points.map((p) => p.y);
    let minV = Math.min(...vals);
    let maxV = Math.max(...vals);
    if (minV === maxV) { minV = Math.max(0, minV - 5); maxV += 5; }
    const range = maxV - minV || 1;
    const cw = W - padL - padR;
    const ch = H - padT - padB;

    const coords = points.map((p, idx) => {
      const x = points.length === 1 ? padL + cw / 2 : padL + (idx / (points.length - 1)) * cw;
      const y = padT + ch - ((p.y - minV) / range) * ch;
      return { x: x.toFixed(1), y: y.toFixed(1), label: p.label, val: p.y };
    });

    const poly = coords.map((c) => `${c.x},${c.y}`).join(' ');
    const dots = coords.map((c) => `<circle cx="${c.x}" cy="${c.y}" r="3.5" fill="${colorHex}" />`).join('');
    const last = coords[coords.length - 1];
    return `
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
        <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" stroke="#334155" stroke-width="1" />
        <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="#334155" stroke-width="1" />
        <text x="4" y="${padT + 8}" fill="#94A3B8" font-size="10">${Math.round(maxV)}</text>
        <text x="4" y="${H - padB}" fill="#94A3B8" font-size="10">${Math.round(minV)}</text>
        <polyline fill="none" stroke="${colorHex}" stroke-width="2.5" points="${poly}" />
        ${dots}
        <text x="${padL}" y="${H - 8}" fill="#94A3B8" font-size="10">${esc(coords[0].label)}</text>
        <text x="${W - padR - 36}" y="${H - 8}" fill="#94A3B8" font-size="10">${esc(last.label)}</text>
        <text x="${Math.min(W - 46, Math.max(padL, Number(last.x) - 10))}" y="${Math.max(12, Number(last.y) - 8)}" fill="${colorHex}" font-size="10.5" font-weight="bold">${last.val}</text>
      </svg>
    `;
  }

  function renderCalendar() {
    $('CalendarMonthText').textContent = E.formatMonthYear(calYear, calMonth);
    const grid = $('CalendarGrid');
    grid.innerHTML = '';

    const firstDay = new Date(calYear, calMonth, 1);
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;

    for (let i = 0; i < startOffset; i++) grid.appendChild(document.createElement('div'));

    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const workout = data.Workouts.find((w) => w.Date === iso);
      const hasMeals = data.Meals.some((m) => m.Date === iso);
      const selected = iso === selectedCalDate;

      const cell = document.createElement('button');
      cell.type = 'button';
      let cls = 'cal-cell';
      if (selected) cls += ' selected';
      if (workout) cls += workout.IsRestDay ? ' off' : ' gym';
      cell.className = cls;

      const dots = (workout ? (workout.IsRestDay ? '☕' : '🟢') : '') + (hasMeals ? '🔵' : '');
      cell.innerHTML = `<span class="cal-cell-num">${day}</span><span class="cal-cell-dots">${dots}</span>`;
      cell.addEventListener('click', () => {
        selectedCalDate = iso;
        renderCalendar();
      });
      grid.appendChild(cell);
    }

    $('CalDetailDateText').textContent = E.formatTurkishDate(selectedCalDate);
    const sum = E.getDailySummary(data, selectedCalDate);
    const w = data.Workouts.find((x) => x.Date === selectedCalDate);
    const weight = data.WeightHistory.find((x) => x.Date === selectedCalDate);
    const detailLines = [];
    if (w) {
      if (w.IsRestDay) detailLines.push('☕ Dinlenme Günü (OFF)');
      else {
        detailLines.push(`🏋️ ${w.Title} (${w.DurationMinutes} dk, ${E.calcSessionSets(w)} set, ${E.calcSessionVolume(w)} kg hacim)`);
        for (const ex of (w.Exercises || []).slice(0, 6)) {
          detailLines.push(`  • ${ex.ExerciseName}: ${E.formatExerciseSetsSummary(ex)}`);
        }
      }
    } else {
      detailLines.push('🏋️ Antrenman kaydı yok.');
    }
    detailLines.push('');
    detailLines.push(`🥗 Beslenme: ${sum.calories} kcal • P:${sum.proteinG}g K:${sum.carbG}g Y:${sum.fatG}g • Su:${sum.waterMl} ml`);
    if (weight) detailLines.push(`⚖️ Tartı: ${weight.WeightKg} kg`);
    $('CalDetailBodyText').textContent = detailLines.join('\n');
  }

  function refreshAnalytics() {
    renderCalendar();

    const todayIso = E.toIsoDate(new Date());
    const calPts = [];
    for (let i = 13; i >= 0; i--) {
      const iso = E.addDaysIso(todayIso, -i);
      const sum = E.getDailySummary(data, iso);
      calPts.push({ label: iso.slice(5), y: sum.calories });
    }
    $('CaloriesChartWrap').innerHTML = buildSvgLineChart(calPts, '#22C55E', 'Kalori verisi bekleniyor.');

    const exNames = [...new Set(data.Workouts.filter((w) => !w.IsRestDay).flatMap((w) => (w.Exercises || []).map((e) => e.ExerciseName).filter(Boolean)))];
    const exCombo = $('AnalyticsExerciseCombo');
    const prevEx = exCombo.value;
    exCombo.innerHTML = exNames.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
    if (exNames.length > 0 && exNames.includes(prevEx)) exCombo.value = prevEx;

    const selEx = exCombo.value;
    const exPts = selEx
      ? data.Workouts
          .filter((w) => !w.IsRestDay && (w.Exercises || []).some((e) => e.ExerciseName === selEx))
          .sort((a, b) => a.Date.localeCompare(b.Date))
          .map((w) => ({
            label: w.Date.slice(5),
            y: Math.max(...w.Exercises.filter((e) => e.ExerciseName === selEx).map((e) => E.getExerciseMaxWeight(e)))
          }))
      : [];
    $('ExerciseChartWrap').innerHTML = buildSvgLineChart(exPts, '#38BDF8', 'Hareket seçildikçe grafik görünür.');

    const wPts = [...data.WeightHistory].sort((a, b) => a.Date.localeCompare(b.Date)).map((w) => ({ label: w.Date.slice(5), y: w.WeightKg }));
    $('WeightChartWrap').innerHTML = buildSvgLineChart(wPts, '#F59E0B', 'Kilo ölçümü girdikçe grafik oluşur.');

    const prs = E.getPersonalRecords(data);
    $('PrListPanel').innerHTML = prs.length === 0
      ? '<p class="muted small">Henüz PR kaydı yok.</p>'
      : prs.map((pr) => `
        <div class="row-card">
          <div class="row-card-main">
            <div class="row-card-title">${esc(pr.exerciseName)} <span class="muted small">[${esc(pr.muscleGroup)}]</span></div>
            <div class="row-card-macros">Max: ${pr.maxWeightKg} kg • Tah. 1RM: ${pr.best1RM} kg • ${pr.sessionCount} seans</div>
          </div>
        </div>
      `).join('');
  }

  // ==================== 6. PROFILE & WEIGHT ====================
  function refreshProfile() {
    const p = data.Profile;
    $('ProfNameBox').value = p.Name;
    $('ProfHeightBox').value = p.HeightCm;
    $('ProfWeightBox').value = p.CurrentWeightKg;
    $('ProfTargetWeightBox').value = p.TargetWeightKg;

    $('ProfAgeBox').value = p.Age;
    $('ProfGoalCombo').value = p.GoalType;
    $('ProfWeeklyWorkoutsBox').value = p.WeeklyWorkoutGoal;
    $('ProfWaterBox').value = p.DailyWaterGoalMl;
    $('ProfCalBox').value = p.DailyCalorieGoal;
    $('ProfProtBox').value = p.DailyProteinGoal;
    $('ProfCarbBox').value = p.DailyCarbGoal;
    $('ProfFatBox').value = p.DailyFatGoal;

    $('GoalsStatusText').textContent = p.GoalsEnabled
      ? `Aktif: ${p.DailyCalorieGoal} kcal • ${p.DailyProteinGoal}g Protein`
      : 'Şu an kapalı (sadece kayıt & gözlem modu)';
    $('GoalsPanel').classList.toggle('hidden', !goalsPanelOpen);
    $('ReportPreviewWrap').classList.toggle('hidden', !reportPreviewOpen);

    const ordered = [...data.WeightHistory].sort((a, b) => a.Date.localeCompare(b.Date));
    if (ordered.length >= 2) {
      const diff = E.round1(ordered[ordered.length - 1].WeightKg - ordered[0].WeightKg);
      $('WeightTrendSummaryText').textContent = `${ordered[0].WeightKg} → ${ordered[ordered.length - 1].WeightKg} kg (${diff >= 0 ? '+' : ''}${diff} kg)`;
    } else if (ordered.length === 1) {
      $('WeightTrendSummaryText').textContent = `Güncel: ${ordered[0].WeightKg} kg`;
    } else {
      $('WeightTrendSummaryText').textContent = 'Henüz ölçüm yok';
    }

    $('WeightHistoryList').innerHTML = [...data.WeightHistory].sort((a, b) => b.Date.localeCompare(a.Date)).map((w) => `
      <div class="row-card">
        <div class="row-card-main">
          <div class="row-card-title">${esc(w.Date)} — ${w.WeightKg} kg</div>
          <div class="row-card-sub">${esc(w.Note || '')}</div>
        </div>
        <button class="btn btn-danger btn-sm" data-del-weight="${esc(w.Date)}" type="button">Sil</button>
      </div>
    `).join('');

    $('WeightHistoryList').querySelectorAll('[data-del-weight]').forEach((b) => {
      b.addEventListener('click', () => {
        data.WeightHistory = data.WeightHistory.filter((w) => w.Date !== b.dataset.delWeight);
        saveAndRefresh('Kilo kaydı silindi.');
      });
    });

    $('ReportPreviewBox').value = E.exportCoachReport(data);
  }

  function saveWeightForDate(iso, rawVal, note) {
    const val = parseFloat(String(rawVal || '').replace(',', '.'));
    if (Number.isNaN(val) || val < 30 || val > 250) {
      showToast('Geçerli bir kilo (30-250 kg) gir.');
      return;
    }
    const kg = E.round1(val);
    const existing = data.WeightHistory.find((w) => w.Date === iso);
    if (existing) {
      existing.WeightKg = kg;
      if (note) existing.Note = note;
    } else {
      data.WeightHistory.push({ Date: iso, WeightKg: kg, Note: note || '' });
    }
    data.Profile.CurrentWeightKg = kg;
    $('DashQuickWeightBox').value = kg;
    $('WorkoutQuickWeightBox').value = kg;
    saveAndRefresh(`⚖️ ${kg} kg kaydedildi!`);
  }

  function refreshAll() {
    refreshDashboard();
    refreshFeedback();
    refreshNutrition();
    refreshWorkout();
    if (activeTab === 'Analytics') refreshAnalytics();
    refreshProfile();
  }

  // ==================== EVENT WIRING ====================
  function bindEvents() {
    document.querySelectorAll('.nav-btn').forEach((b) => {
      b.addEventListener('click', () => switchTab(b.dataset.tab));
    });
    document.querySelectorAll('[data-goto]').forEach((b) => {
      b.addEventListener('click', () => switchTab(b.dataset.goto));
    });

    const copyReport = async () => {
      const md = E.exportCoachReport(data);
      $('ReportPreviewBox').value = md;
      try {
        await navigator.clipboard.writeText(md);
        showToast('📋 Rapor kopyalandı! Antigravity\'ye yapıştırabilirsin.');
      } catch {
        reportPreviewOpen = true;
        refreshProfile();
        showToast('Rapor aşağıda açıldı, kopyalayabilirsin.');
      }
    };
    $('TopCopyReportBtn').addEventListener('click', copyReport);
    $('FbCopyReportBtn').addEventListener('click', copyReport);
    $('ProfCopyReportBtn').addEventListener('click', copyReport);

    $('DashQuickWaterBtn').addEventListener('click', () => adjustWater(E.toIsoDate(new Date()), 250));
    $('DashQuickWeightBtn').addEventListener('click', () => saveWeightForDate(E.toIsoDate(new Date()), $('DashQuickWeightBox').value, 'Hızlı tartı'));
    $('WorkoutQuickWeightBtn').addEventListener('click', () => saveWeightForDate(workoutDate, $('WorkoutQuickWeightBox').value, 'Spor günü tartısı'));

    // Nutrition
    $('NutPrevDayBtn').addEventListener('click', () => { nutritionDate = E.addDaysIso(nutritionDate, -1); refreshNutrition(); });
    $('NutNextDayBtn').addEventListener('click', () => { nutritionDate = E.addDaysIso(nutritionDate, 1); refreshNutrition(); });
    $('NutTodayBtn').addEventListener('click', () => { nutritionDate = E.toIsoDate(new Date()); refreshNutrition(); });
    document.querySelectorAll('.water-adj').forEach((b) => {
      b.addEventListener('click', () => adjustWater(nutritionDate, parseInt(b.dataset.delta, 10)));
    });

    $('ToggleRoutineEditorBtn').addEventListener('click', () => { routineEditorOpen = !routineEditorOpen; refreshNutrition(); });
    $('CloseRoutineEditorBtn').addEventListener('click', () => { routineEditorOpen = false; refreshNutrition(); });
    $('FillSampleRoutineBtn').addEventListener('click', () => {
      $('RoutineMealTypeCombo').value = 'Kahvaltı';
      $('RoutineNameBox').value = 'Yulaflı Karışım';
      $('RoutineRawInputBox').value = '1 ölçek proteinocean whey 4 yemek kaşığı yulaf 1 tatlı kaşığı chia 4 yemek kaşığı yoğurt 1 tatlı kaşığı bal';
      $('RoutineRawInputBox').dispatchEvent(new Event('input'));
    });
    $('RoutineRawInputBox').addEventListener('input', () => {
      lastParsedRoutine = E.parseTurkishMeal($('RoutineRawInputBox').value, window.FOOD_DATABASE, data.CustomFoods);
      if (lastParsedRoutine.items.length === 0) {
        $('RoutinePreviewText').textContent = '';
        return;
      }
      const warn = lastParsedRoutine.unmatchedParts.length > 0 ? ` (Tanınmayan: ${lastParsedRoutine.unmatchedParts.join(', ')})` : '';
      $('RoutinePreviewText').textContent = `Hesaplanan (${lastParsedRoutine.items.length} malzeme): ${lastParsedRoutine.totalCalories} kcal • P:${lastParsedRoutine.totalProteinG}g K:${lastParsedRoutine.totalCarbG}g Y:${lastParsedRoutine.totalFatG}g${warn}`;
    });
    $('AddRoutineMealBtn').addEventListener('click', () => {
      lastParsedRoutine = E.parseTurkishMeal($('RoutineRawInputBox').value, window.FOOD_DATABASE, data.CustomFoods);
      if (lastParsedRoutine.items.length === 0) { showToast('Önce içindekileri yaz.'); return; }
      const mealType = $('RoutineMealTypeCombo').value;
      const name = $('RoutineNameBox').value.trim() || `${mealType} Rutinim`;
      data.RoutineMeals.push({
        Id: E.newId(),
        MealType: mealType,
        Name: name,
        RawIngredientsText: $('RoutineRawInputBox').value.trim(),
        PortionNote: lastParsedRoutine.summaryPortionText,
        Calories: lastParsedRoutine.totalCalories,
        ProteinG: lastParsedRoutine.totalProteinG,
        CarbG: lastParsedRoutine.totalCarbG,
        FatG: lastParsedRoutine.totalFatG
      });
      $('RoutineNameBox').value = '';
      $('RoutineRawInputBox').value = '';
      $('RoutinePreviewText').textContent = '';
      saveAndRefresh(`Rutin eklendi: ${name}`);
    });

    document.querySelectorAll('[data-mode]').forEach((b) => {
      b.addEventListener('click', () => switchExtraMode(b.dataset.mode));
    });
    $('FoodCategoryPanel').querySelectorAll('.chip').forEach((c) => {
      c.addEventListener('click', () => {
        selectedFoodCategory = c.dataset.cat;
        $('FoodCategoryPanel').querySelectorAll('.chip').forEach((x) => x.classList.toggle('active', x === c));
        refreshFoodPresetList();
      });
    });
    $('FoodSearchBox').addEventListener('input', refreshFoodPresetList);
    $('FoodPresetCombo').addEventListener('change', () => {
      applySelectedPresetDefaults();
      renderQuickFoodResults($('FoodSearchBox').value);
    });
    $('PresetAmountBox').addEventListener('input', updatePresetPreview);

    $('QuickAddPresetBtn').addEventListener('click', () => {
      const v = computePresetValues();
      if (!v) return;
      data.Meals.push({
        Id: E.newId(),
        Date: nutritionDate,
        MealType: $('PresetMealTypeCombo').value,
        FoodName: v.preset.Name,
        PortionNote: v.portion,
        Calories: v.cal,
        ProteinG: v.prot,
        CarbG: v.carb,
        FatG: v.fat
      });
      saveAndRefresh(`${v.preset.Name} (${v.cal} kcal) eklendi.`);
    });

    $('AppendPresetToMixBtn').addEventListener('click', () => {
      const v = computePresetValues();
      if (!v) return;
      const part = `${v.portion} ${v.preset.Name}`;
      const cur = $('SmartMixInputBox').value.trim();
      $('SmartMixInputBox').value = cur ? `${cur} ve ${part}` : part;
      switchExtraMode('Mix');
      updateSmartMixPreview();
    });

    $('FillMealFromPresetBtn').addEventListener('click', () => {
      const v = computePresetValues();
      if (!v) return;
      $('MealTypeCombo').value = $('PresetMealTypeCombo').value;
      $('MealFoodBox').value = v.preset.Name;
      $('MealPortionBox').value = v.portion;
      $('MealCalBox').value = v.cal;
      $('MealProtBox').value = v.prot;
      $('MealCarbBox').value = v.carb;
      $('MealFatBox').value = v.fat;
      switchExtraMode('Manual');
    });

    $('DeleteCustomFoodBtn').addEventListener('click', () => {
      const p = getSelectedPreset();
      if (!p || !p.IsCustom) return;
      data.CustomFoods = data.CustomFoods.filter((f) => !(f.Name.toLowerCase() === p.Name.toLowerCase() && f.UnitLabel === p.UnitLabel));
      saveData(data);
      refreshFoodPresetList();
      showToast(`'${p.Name}' favorilerden silindi.`);
    });

    $('FillSampleMixBtn').addEventListener('click', () => {
      $('SmartMixNameBox').value = 'Akşam Yemeğim';
      $('SmartMixInputBox').value = 'köri soslu kremalı tavuk ve 200 gr tereyağlı pilav';
      updateSmartMixPreview();
    });
    $('SmartMixInputBox').addEventListener('input', updateSmartMixPreview);
    $('ClearMixInputBtn').addEventListener('click', () => {
      $('SmartMixInputBox').value = '';
      $('SmartMixNameBox').value = '';
      updateSmartMixPreview();
    });
    $('AddMixCombinedBtn').addEventListener('click', () => {
      if (lastParsedMix.items.length === 0) { showToast('Önce en az 1 besin yaz.'); return; }
      const mealType = $('SmartMixMealTypeCombo').value;
      const custom = $('SmartMixNameBox').value.trim();
      const foodName = custom || (lastParsedMix.items.length === 1 ? lastParsedMix.items[0].foodName : `${mealType} Karışımı (${lastParsedMix.items.length} kalem)`);
      data.Meals.push({
        Id: E.newId(),
        Date: nutritionDate,
        MealType: mealType,
        FoodName: foodName,
        PortionNote: lastParsedMix.summaryPortionText,
        Calories: lastParsedMix.totalCalories,
        ProteinG: lastParsedMix.totalProteinG,
        CarbG: lastParsedMix.totalCarbG,
        FatG: lastParsedMix.totalFatG
      });
      $('SmartMixInputBox').value = '';
      $('SmartMixNameBox').value = '';
      saveAndRefresh(`${foodName} (${lastParsedMix.totalCalories} kcal) eklendi.`);
    });
    $('AddMixSeparatelyBtn').addEventListener('click', () => {
      if (lastParsedMix.items.length === 0) { showToast('Önce en az 1 besin yaz.'); return; }
      const mealType = $('SmartMixMealTypeCombo').value;
      for (const it of lastParsedMix.items) {
        data.Meals.push({
          Id: E.newId(),
          Date: nutritionDate,
          MealType: mealType,
          FoodName: it.foodName,
          PortionNote: it.quantityText,
          Calories: it.calories,
          ProteinG: it.proteinG,
          CarbG: it.carbG,
          FatG: it.fatG
        });
      }
      const n = lastParsedMix.items.length;
      $('SmartMixInputBox').value = '';
      $('SmartMixNameBox').value = '';
      saveAndRefresh(`${n} kalem ayrı ayrı eklendi.`);
    });
    $('SaveMixToRoutineBtn').addEventListener('click', () => {
      if (lastParsedMix.items.length === 0) { showToast('Rutine kaydetmek için malzeme yaz.'); return; }
      const mealType = $('SmartMixMealTypeCombo').value;
      const name = $('SmartMixNameBox').value.trim() || `${mealType} Rutinim`;
      data.RoutineMeals.push({
        Id: E.newId(),
        MealType: mealType,
        Name: name,
        RawIngredientsText: $('SmartMixInputBox').value.trim(),
        PortionNote: lastParsedMix.summaryPortionText,
        Calories: lastParsedMix.totalCalories,
        ProteinG: lastParsedMix.totalProteinG,
        CarbG: lastParsedMix.totalCarbG,
        FatG: lastParsedMix.totalFatG
      });
      saveAndRefresh(`⭐ '${name}' rutin tuşlarına eklendi!`);
    });

    // Manuel tabak tahmin butonları
    const platePresets = {
      light: { portion: '1 hafif tabak', cal: 320, prot: 24, carb: 30, fat: 10 },
      home: { portion: '1 lokanta tabağı', cal: 520, prot: 28, carb: 52, fat: 20 },
      creamy: { portion: '1 soslu/kremalı tabak', cal: 680, prot: 38, carb: 48, fat: 34 }
    };
    document.querySelectorAll('.plate-tpl').forEach((b) => {
      b.addEventListener('click', () => {
        const t = platePresets[b.dataset.plate];
        if (!t) return;
        $('MealPortionBox').value = t.portion;
        $('MealCalBox').value = t.cal;
        $('MealProtBox').value = t.prot;
        $('MealCarbBox').value = t.carb;
        $('MealFatBox').value = t.fat;
        showToast('Tahmini değerler dolduruldu.');
      });
    });

    $('AddManualMealBtn').addEventListener('click', () => {
      const foodName = $('MealFoodBox').value.trim();
      if (!foodName) { showToast('Yiyecek adı gir.'); return; }
      const cal = Math.max(0, Math.round(parseFloat($('MealCalBox').value) || 0));
      const prot = E.round1(Math.max(0, parseFloat($('MealProtBox').value) || 0));
      const carb = E.round1(Math.max(0, parseFloat($('MealCarbBox').value) || 0));
      const fat = E.round1(Math.max(0, parseFloat($('MealFatBox').value) || 0));
      const portion = $('MealPortionBox').value.trim();
      data.Meals.push({
        Id: E.newId(),
        Date: nutritionDate,
        MealType: $('MealTypeCombo').value,
        FoodName: foodName,
        PortionNote: portion,
        Calories: cal,
        ProteinG: prot,
        CarbG: carb,
        FatG: fat
      });
      if ($('SaveAsCustomFoodCheck').checked) {
        const unit = portion || 'porsiyon';
        data.CustomFoods = data.CustomFoods.filter((f) => f.Name.toLowerCase() !== foodName.toLowerCase());
        data.CustomFoods.unshift({ Name: foodName, Category: 'Favorilerim', UnitLabel: unit, BaseAmount: 1, Calories: cal, ProteinG: prot, CarbG: carb, FatG: fat, IsCustom: true });
        $('SaveAsCustomFoodCheck').checked = false;
        refreshFoodPresetList();
      }
      $('MealFoodBox').value = '';
      $('MealPortionBox').value = '';
      $('MealCalBox').value = '0';
      $('MealProtBox').value = '0';
      $('MealCarbBox').value = '0';
      $('MealFatBox').value = '0';
      saveAndRefresh(`${foodName} eklendi.`);
    });

    // Workout
    $('WorkoutPrevWeekBtn').addEventListener('click', () => { workoutDate = E.addDaysIso(workoutDate, -7); refreshWorkout(); });
    $('WorkoutNextWeekBtn').addEventListener('click', () => { workoutDate = E.addDaysIso(workoutDate, 7); refreshWorkout(); });
    $('WorkoutTodayBtn').addEventListener('click', () => { workoutDate = E.toIsoDate(new Date()); refreshWorkout(); });

    document.querySelectorAll('[data-split]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const splitKey = btn.dataset.split;
        const list = E.createTemplateExercisesWithLastWeights(data, splitKey);
        const title = splitKey === 'Üst Vücut' ? 'Üst Vücut Günü' : `${splitKey} Günü`;
        const s = getOrCreateWorkoutSession(workoutDate, title);
        s.IsRestDay = false;
        s.Title = title;
        s.Exercises = list;
        saveAndRefresh(`${title} (${list.length} hareket) yüklendi!`);
      });
    });

    $('MarkRestDayBtn').addEventListener('click', () => {
      const s = getOrCreateWorkoutSession(workoutDate, 'OFF — Dinlenme Günü');
      s.IsRestDay = true;
      s.Title = 'OFF — Dinlenme Günü';
      s.DurationMinutes = 0;
      s.Exercises = [];
      saveAndRefresh('☕ OFF (Dinlenme Günü) kaydedildi.');
    });

    const deleteSession = () => {
      const idx = data.Workouts.findIndex((w) => w.Date === workoutDate);
      if (idx < 0) { showToast('Silinecek antrenman kaydı yok.'); return; }
      data.Workouts.splice(idx, 1);
      saveAndRefresh('Günün antrenman kaydı silindi.');
    };
    $('RemoveOffBtn').addEventListener('click', deleteSession);
    $('DeleteWorkoutSessionBtn').addEventListener('click', deleteSession);
    $('SaveGridChangesBtn').addEventListener('click', () => saveAndRefresh('Tüm setler kaydedildi!'));

    $('ExerciseNameSelect').innerHTML = (window.EXERCISE_PRESETS || []).map((e) => `<option value="${esc(e.name)}">${esc(e.name)}</option>`).join('');
    $('ExerciseNameSelect').addEventListener('change', updateExerciseHint);
    $('CustomExerciseNameInput').addEventListener('input', updateExerciseHint);

    $('AddExerciseBtn').addEventListener('click', () => {
      const name = $('CustomExerciseNameInput').value.trim() || $('ExerciseNameSelect').value;
      if (!name) return;
      const setsCount = E.clamp(parseInt($('ExerciseSetsBox').value, 10) || 3, 1, 15);
      const reps = Math.max(1, parseInt($('ExerciseRepsBox').value, 10) || 8);
      const weight = Math.max(0, E.round1(parseFloat($('ExerciseWeightBox').value) || 0));
      const setEntries = Array.from({ length: setsCount }, () => ({ weightKg: weight, reps }));
      const s = getOrCreateWorkoutSession(workoutDate, $('WorkoutTitleBox').value.trim() || 'Antrenman');
      s.IsRestDay = false;
      s.Exercises.push(E.syncExerciseFromSets({
        Id: E.newId(),
        ExerciseName: name,
        MuscleGroup: $('MuscleGroupCombo').value,
        Sets: setsCount,
        Reps: reps,
        WeightKg: weight,
        SetEntries: setEntries
      }));
      $('CustomExerciseNameInput').value = '';
      saveAndRefresh(`${name} (${setsCount} set) eklendi!`);
    });

    $('SaveWorkoutMetaBtn').addEventListener('click', () => {
      const s = getOrCreateWorkoutSession(workoutDate, $('WorkoutTitleBox').value.trim() || 'Antrenman');
      s.Title = $('WorkoutTitleBox').value.trim() || 'Antrenman';
      s.DurationMinutes = E.clamp(parseInt($('WorkoutDurationBox').value, 10) || 60, 0, 360);
      s.EnergyRating = E.clamp(parseInt($('WorkoutEnergyCombo').value, 10) || 4, 1, 5);
      s.Notes = $('WorkoutNotesBox').value.trim();
      saveAndRefresh('Seans detayları kaydedildi.');
    });

    $('CopyPrevWorkoutBtn').addEventListener('click', () => {
      const title = $('WorkoutTitleBox').value.trim().toLowerCase();
      const prev = data.Workouts
        .filter((w) => !w.IsRestDay && w.Date !== workoutDate && (w.Exercises || []).length > 0)
        .sort((a, b) => b.Date.localeCompare(a.Date))
        .find((w) => !title || (w.Title || '').toLowerCase() === title)
        || data.Workouts.filter((w) => !w.IsRestDay && w.Date !== workoutDate && (w.Exercises || []).length > 0).sort((a, b) => b.Date.localeCompare(a.Date))[0];

      if (!prev) { showToast('Kopyalanacak önceki antrenman bulunamadı.'); return; }
      const s = getOrCreateWorkoutSession(workoutDate, prev.Title);
      s.IsRestDay = false;
      s.Title = prev.Title;
      s.DurationMinutes = prev.DurationMinutes;
      s.Exercises = (prev.Exercises || []).map((ex) => {
        const clonedSets = Array.isArray(ex.SetEntries) && ex.SetEntries.length > 0
          ? ex.SetEntries.map((st) => ({ ...st }))
          : E.ensureSetEntries({ ...ex });
        return { ...ex, Id: E.newId(), SetEntries: clonedSets };
      });
      saveAndRefresh(`Önceki '${prev.Title}' (${prev.Date}) kopyalandı!`);
    });

    // Analytics
    $('CalPrevMonthBtn').addEventListener('click', () => { calMonth--; if (calMonth < 0) { calMonth = 11; calYear--; } renderCalendar(); });
    $('CalNextMonthBtn').addEventListener('click', () => { calMonth++; if (calMonth > 11) { calMonth = 0; calYear++; } renderCalendar(); });
    $('CalOpenWorkoutBtn').addEventListener('click', () => { workoutDate = selectedCalDate; switchTab('Workout'); refreshWorkout(); });
    $('CalOpenNutritionBtn').addEventListener('click', () => { nutritionDate = selectedCalDate; switchTab('Nutrition'); refreshNutrition(); });
    $('AnalyticsExerciseCombo').addEventListener('change', refreshAnalytics);

    // Profile (Sadeleştirilmiş)
    $('SaveProfileBtn').addEventListener('click', () => {
      data.Profile.Name = $('ProfNameBox').value.trim() || 'Sporcu';
      data.Profile.HeightCm = E.clamp(parseFloat($('ProfHeightBox').value) || 178, 120, 230);
      data.Profile.CurrentWeightKg = E.clamp(parseFloat($('ProfWeightBox').value) || 75, 35, 250);
      data.Profile.TargetWeightKg = E.clamp(parseFloat($('ProfTargetWeightBox').value) || 75, 35, 250);
      saveAndRefresh('Bilgilerin kaydedildi!');
    });

    $('ToggleReportPreviewBtn').addEventListener('click', () => {
      reportPreviewOpen = !reportPreviewOpen;
      refreshProfile();
    });

    $('ToggleGoalsPanelBtn').addEventListener('click', () => {
      goalsPanelOpen = !goalsPanelOpen;
      refreshProfile();
    });

    $('AutoCalcMacrosBtn').addEventListener('click', () => {
      const temp = {
        ...data.Profile,
        Age: E.clamp(parseInt($('ProfAgeBox').value, 10) || 22, 14, 90),
        HeightCm: E.clamp(parseFloat($('ProfHeightBox').value) || 178, 120, 230),
        CurrentWeightKg: E.clamp(parseFloat($('ProfWeightBox').value) || 75, 35, 250),
        GoalType: $('ProfGoalCombo').value,
        WeeklyWorkoutGoal: E.clamp(parseInt($('ProfWeeklyWorkoutsBox').value, 10) || 4, 1, 7)
      };
      const rec = E.calculateRecommendedMacros(temp);
      $('ProfCalBox').value = rec.calories;
      $('ProfProtBox').value = rec.protein;
      $('ProfCarbBox').value = rec.carb;
      $('ProfFatBox').value = rec.fat;
      $('ProfWaterBox').value = rec.waterMl;
      showToast('Makro önerisi hesaplandı.');
    });

    $('SaveGoalsBtn').addEventListener('click', () => {
      const p = data.Profile;
      p.Age = E.clamp(parseInt($('ProfAgeBox').value, 10) || 22, 14, 90);
      p.GoalType = $('ProfGoalCombo').value;
      p.WeeklyWorkoutGoal = E.clamp(parseInt($('ProfWeeklyWorkoutsBox').value, 10) || 4, 1, 7);
      p.DailyWaterGoalMl = E.clamp(parseInt($('ProfWaterBox').value, 10) || 3000, 1000, 8000);
      p.DailyCalorieGoal = E.clamp(parseInt($('ProfCalBox').value, 10) || 2500, 1000, 8000);
      p.DailyProteinGoal = E.clamp(parseInt($('ProfProtBox').value, 10) || 140, 30, 500);
      p.DailyCarbGoal = E.clamp(parseInt($('ProfCarbBox').value, 10) || 280, 20, 900);
      p.DailyFatGoal = E.clamp(parseInt($('ProfFatBox').value, 10) || 75, 20, 300);
      p.GoalsEnabled = true;
      saveAndRefresh('Makro hedefleri aktif edildi!');
    });

    $('DisableGoalsBtn').addEventListener('click', () => {
      data.Profile.GoalsEnabled = false;
      goalsPanelOpen = false;
      saveAndRefresh('Hedefler kapatıldı — sade gözlem moduna geçildi.');
    });

    $('WeightDateBox').value = E.toIsoDate(new Date());
    $('AddWeightBtn').addEventListener('click', () => {
      const iso = $('WeightDateBox').value || E.toIsoDate(new Date());
      saveWeightForDate(iso, $('WeightInputBox').value, $('WeightNoteBox').value.trim());
      $('WeightNoteBox').value = '';
    });

    $('DownloadBackupBtn').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `gymtakip_yedek_${E.toIsoDate(new Date())}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('💾 JSON yedek indirildi!');
    });

    $('UploadBackupInput').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (!parsed || !parsed.Profile) throw new Error('Geçersiz GymTakip yedek dosyası');
        localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
        data = loadData();
        refreshFoodPresetList();
        saveAndRefresh('📂 Yedek başarıyla geri yüklendi!');
      } catch (err) {
        showToast('Yedek yüklenemedi: ' + err.message);
      } finally {
        e.target.value = '';
      }
    });

    $('ResetAllDataBtn').addEventListener('click', () => {
      if (!window.confirm('Telefondaki tüm kayıtların silinip sıfırlansın mı? (4 rutin tuşun korunur)')) return;
      data = createEmptyData();
      saveAndRefresh('Veriler sıfırlandı.');
    });
  }

  // ==================== INIT ====================
  bindEvents();
  refreshFoodPresetList();
  refreshAll();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      const hadController = Boolean(navigator.serviceWorker.controller);
      let refreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (hadController && !refreshing) {
          refreshing = true;
          window.location.reload();
        }
      });
      navigator.serviceWorker.register('./sw.js?v=6.2').then((reg) => {
        reg.update().catch(() => {});
      }).catch(() => {});
    });
  }
})();
