// GymTakip v6.0 — Mobil PWA Ana Uygulama Kontrolcüsü (PC v6.0 ile birebir uyumlu)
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
    const today = E.toIsoDate(new Date());
    const defaults = (window.DEFAULT_ROUTINE_MEALS || []).map((r) => ({ ...r, Id: E.newId() }));
    return {
      Profile: {
        OnboardingCompleted: false,
        NutritionRoutineSetupDone: true,
        RoutineDefaultsInitializedV6: true,
        LastDailyRoutinePromptDate: '',
        Name: 'Sporcu',
        Age: 22,
        HeightCm: 178,
        CurrentWeightKg: 75,
        TargetWeightKg: 78,
        Gender: 'Erkek',
        GoalType: 'Kas Kazanımı (Bulk)',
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
        RoutineMeals: Array.isArray(parsed.RoutineMeals) ? parsed.RoutineMeals : base.RoutineMeals
      };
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

  function saveData(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (err) {
      showToast('Kayıt sırasında depolama hatası: ' + err.message);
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
  let onboardingStep = 1;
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

  // ==================== NAVIGATION ====================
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

  // ==================== FEEDBACK RENDER HELPER ====================
  function renderFeedbackCards(container, items) {
    container.innerHTML = items.map((fb) => `
      <div class="fb-card ${esc(fb.severity)}">
        <div class="fb-title">[${esc(fb.category)}] ${esc(fb.title)}</div>
        <div class="fb-msg">${esc(fb.message)}</div>
      </div>
    `).join('');
  }

  // ==================== 1. DASHBOARD ====================
  function refreshDashboard() {
    const today = E.toIsoDate(new Date());
    const sum = E.getDailySummary(data, today);
    const weeklyCount = E.getWeeklyWorkoutCount(data, today);
    const weeklyOffs = E.getWeeklyRestDayCount(data, today);
    const streak = E.getActiveStreakDays(data, today);
    const score = E.calculateDailyScore(data, today);
    const p = data.Profile;

    $('TopUserSubtitle').textContent = `${p.Name || 'Sporcu'} • ${p.GoalType}`;
    $('DashGreetingText').textContent = `Merhaba, ${p.Name || 'Sporcu'}!`;
    $('DashDateText').textContent = E.formatTurkishDate(today);

    const scoreColor = score.totalScore >= 80 ? '#22C55E' : score.totalScore >= 55 ? '#38BDF8' : '#F59E0B';
    $('DashScoreGrade').textContent = score.grade;
    $('DashScoreGrade').style.color = scoreColor;
    $('DashScoreVal').textContent = `${score.totalScore} / 100`;
    $('DashScoreHeadline').textContent = score.headline;
    $('DashScoreNote').textContent = score.summaryNote;

    const calGoal = Math.max(1, p.DailyCalorieGoal);
    const protGoal = Math.max(1, p.DailyProteinGoal);
    const carbGoal = Math.max(1, p.DailyCarbGoal);
    const waterGoal = Math.max(1, p.DailyWaterGoalMl);

    const remCal = calGoal - sum.calories;
    $('KpiCalVal').textContent = `${sum.calories} / ${calGoal}`;
    $('KpiCalSub').textContent = remCal >= 0 ? `${remCal} kcal kaldı` : `${Math.abs(remCal)} kcal hedef üstü`;

    const protPct = Math.round((sum.proteinG / protGoal) * 100);
    $('KpiProtVal').textContent = `${sum.proteinG} / ${protGoal} g`;
    $('KpiProtSub').textContent = `%${protPct} tamamlandı`;

    $('KpiWorkoutVal').textContent = `${weeklyCount} / ${p.WeeklyWorkoutGoal} gün`;
    $('KpiStreakSub').textContent = `${weeklyOffs} OFF • Seri: ${streak} gün`;

    const weights = [...data.WeightHistory].sort((a, b) => b.Date.localeCompare(a.Date));
    const latestW = weights.length > 0 ? weights[0].WeightKg : p.CurrentWeightKg;
    $('KpiWeightVal').textContent = `${latestW} kg`;
    $('KpiWeightSub').textContent = `Hedef: ${p.TargetWeightKg} kg`;
    if (!$('DashQuickWeightBox').value) $('DashQuickWeightBox').value = latestW;

    $('DashCalText').textContent = `${sum.calories} / ${calGoal} kcal`;
    $('DashCalBar').style.width = `${Math.min(100, (sum.calories / calGoal) * 100)}%`;

    $('DashProtText').textContent = `${sum.proteinG} / ${protGoal} g`;
    $('DashProtBar').style.width = `${Math.min(100, (sum.proteinG / protGoal) * 100)}%`;

    $('DashCarbText').textContent = `${sum.carbG} / ${carbGoal} g`;
    $('DashCarbBar').style.width = `${Math.min(100, (sum.carbG / carbGoal) * 100)}%`;

    $('DashWaterText').textContent = `${sum.waterMl} / ${waterGoal} ml`;
    $('DashWaterBar').style.width = `${Math.min(100, (sum.waterMl / waterGoal) * 100)}%`;

    renderFeedbackCards($('DashboardFeedbackPanel'), E.generateCoachFeedback(data, today));
    $('DashCustomPlanText').textContent = p.CustomPlanSummary || E.buildCustomPlanSummary(data);
  }

  // ==================== 2. FEEDBACK ====================
  function refreshFeedback() {
    const today = E.toIsoDate(new Date());
    const score = E.calculateDailyScore(data, today);
    const scoreColor = score.totalScore >= 80 ? '#22C55E' : score.totalScore >= 55 ? '#38BDF8' : '#F59E0B';

    $('FbGradeText').textContent = score.grade;
    $('FbGradeText').style.color = scoreColor;
    $('FbTotalScoreText').textContent = `${score.totalScore} / 100`;
    $('FbHeadlineText').textContent = score.headline;

    $('FbCalScoreText').textContent = `${score.calorieScore} / 30`;
    $('FbCalScoreBar').style.width = `${(score.calorieScore / 30) * 100}%`;
    $('FbProtScoreText').textContent = `${score.proteinScore} / 35`;
    $('FbProtScoreBar').style.width = `${(score.proteinScore / 35) * 100}%`;
    $('FbWaterScoreText').textContent = `${score.waterScore} / 15`;
    $('FbWaterScoreBar').style.width = `${(score.waterScore / 15) * 100}%`;
    $('FbWorkoutScoreText').textContent = `${score.workoutScore} / 20`;
    $('FbWorkoutScoreBar').style.width = `${(score.workoutScore / 20) * 100}%`;

    renderFeedbackCards($('FbDetailedInsightsPanel'), E.generateCoachFeedback(data, today));

    const volumes = E.getWeeklyMuscleVolumes(data, today);
    $('FbMuscleVolumePanel').innerHTML = volumes.map((mv) => {
      const col = mv.severity === 'Good' ? '#22C55E' : mv.severity === 'Warning' ? '#F59E0B' : mv.severity === 'Danger' ? '#F43F5E' : '#38BDF8';
      const pct = Math.min(100, (mv.weeklySets / mv.targetMaxSets) * 100);
      return `
        <div class="bar-item">
          <div class="bar-lbl">
            <span>${esc(mv.muscleGroup)} (${mv.weeklySets}/${mv.targetMinSets}-${mv.targetMaxSets} set)</span>
            <strong style="color:${col}; font-size:11.5px;">${esc(mv.statusLabel)}</strong>
          </div>
          <div class="prog"><div class="prog-fill" style="width:${pct}%; background:${col};"></div></div>
        </div>
      `;
    }).join('');

    const targets = E.getNextExerciseTargets(data);
    $('FbNextTargetsList').innerHTML = targets.length === 0
      ? '<p class="muted small">Antrenman kaydettikçe burada sıradaki kilo hedeflerini göreceksin.</p>'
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
        saveAndRefresh('Rutin öğün silindi.');
      });
    });
  }

  function refreshFoodPresetList() {
    const q = E.foldTurkish($('FoodSearchBox').value);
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
      $('SmartMixUnmatchedText').textContent = `⚠️ Tanınmayan: ${lastParsedMix.unmatchedParts.join(', ')}`;
      $('SmartMixUnmatchedText').classList.remove('hidden');
    } else {
      $('SmartMixUnmatchedText').classList.add('hidden');
    }
  }

  function refreshNutrition() {
    $('NutDateLabel').textContent = E.formatTurkishDate(nutritionDate);
    const sum = E.getDailySummary(data, nutritionDate);
    const p = data.Profile;
    const calG = Math.max(1, p.DailyCalorieGoal);
    const protG = Math.max(1, p.DailyProteinGoal);
    const carbG = Math.max(1, p.DailyCarbGoal);
    const fatG = Math.max(1, p.DailyFatGoal);
    const waterG = Math.max(1, p.DailyWaterGoalMl);

    const remCal = calG - sum.calories;
    const remProt = E.round1(protG - sum.proteinG);
    const remCarb = E.round1(carbG - sum.carbG);
    const banner = $('NutRemainingBannerText');
    banner.textContent = remCal >= 0
      ? `Kalan Bütçe: ${remCal} kcal • ${Math.max(0, remProt)} g P • ${Math.max(0, remCarb)} g K`
      : `Hedefin ${Math.abs(remCal)} kcal üzerindesin • Protein: ${sum.proteinG} / ${protG} g`;
    banner.className = remCal >= 0 ? 'banner-ok' : 'banner-warn';

    $('NutCalText').textContent = `${sum.calories} / ${calG} kcal`;
    $('NutCalBar').style.width = `${Math.min(100, (sum.calories / calG) * 100)}%`;
    $('NutProtText').textContent = `${sum.proteinG} / ${protG} g`;
    $('NutProtBar').style.width = `${Math.min(100, (sum.proteinG / protG) * 100)}%`;
    $('NutCarbText').textContent = `${sum.carbG} / ${carbG} g`;
    $('NutCarbBar').style.width = `${Math.min(100, (sum.carbG / carbG) * 100)}%`;
    $('NutFatText').textContent = `${sum.fatG} / ${fatG} g`;
    $('NutFatBar').style.width = `${Math.min(100, (sum.fatG / fatG) * 100)}%`;
    $('NutWaterText').textContent = `${sum.waterMl} / ${waterG} ml`;
    $('NutWaterBar').style.width = `${Math.min(100, (sum.waterMl / waterG) * 100)}%`;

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

  // ==================== 4. WORKOUT ====================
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

  function refreshWorkout() {
    $('WorkoutDateLabel').textContent = E.formatTurkishDate(workoutDate);
    renderWorkoutWeekStrip();

    const weights = [...data.WeightHistory].sort((a, b) => b.Date.localeCompare(a.Date));
    const latestW = weights.length > 0 ? weights[0].WeightKg : data.Profile.CurrentWeightKg;
    if (!$('WorkoutQuickWeightBox').value) $('WorkoutQuickWeightBox').value = latestW;

    const session = data.Workouts.find((w) => w.Date === workoutDate);
    const isRest = Boolean(session && session.IsRestDay);
    $('RestDayBanner').classList.toggle('hidden', !isRest);
    $('WorkoutExercisesCard').classList.toggle('hidden', isRest);

    if (session) {
      $('WorkoutTitleBox').value = session.Title || 'Antrenman';
      $('WorkoutDurationBox').value = session.DurationMinutes ?? 60;
      $('WorkoutEnergyCombo').value = String(E.clamp(session.EnergyRating || 4, 1, 5));
      $('WorkoutNotesBox').value = session.Notes || '';
      $('WorkoutSummaryText').textContent = `Toplam: ${E.calcSessionSets(session)} set • ${E.calcSessionVolume(session)} kg hacim`;

      const exList = $('WorkoutExercisesList');
      exList.innerHTML = (session.Exercises || []).length === 0
        ? '<p class="muted small">Yukarıdan tek tıkla İtiş / Çekiş / Üst Vücut veya ekstra hareket ekle.</p>'
        : session.Exercises.map((ex, idx) => `
          <div class="ex-card" data-ex-id="${esc(ex.Id)}">
            <div class="card-head" style="margin-bottom:4px;">
              <div>
                <div class="row-card-title">${esc(ex.ExerciseName)}</div>
                <div class="row-card-sub">${esc(ex.MuscleGroup)} • Hacim: ${E.calcExerciseVolume(ex)} kg • 1RM: ${E.calcEstimated1RM(ex)} kg</div>
              </div>
              <button class="btn btn-danger btn-sm" data-del-ex="${esc(ex.Id)}" type="button">Sil</button>
            </div>
            <div class="ex-inputs">
              <div><label style="margin-top:0;">Set</label><input type="number" inputmode="numeric" data-field="Sets" value="${ex.Sets}" /></div>
              <div><label style="margin-top:0;">Tekrar</label><input type="number" inputmode="numeric" data-field="Reps" value="${ex.Reps}" /></div>
              <div><label style="margin-top:0;">Kilo (kg)</label><input type="number" step="0.5" inputmode="decimal" data-field="WeightKg" value="${ex.WeightKg}" /></div>
            </div>
            <div class="ex-foot">
              <div class="btn-row">
                <button class="btn btn-sec btn-sm" data-wdelta="-2.5" type="button">-2.5 kg</button>
                <button class="btn btn-sec btn-sm" data-wdelta="2.5" type="button">+2.5 kg</button>
              </div>
              <span class="muted small">#${idx + 1}</span>
            </div>
          </div>
        `).join('');

      exList.querySelectorAll('.ex-card').forEach((card) => {
        const exId = card.dataset.exId;
        const exObj = session.Exercises.find((e) => e.Id === exId);
        if (!exObj) return;
        card.querySelectorAll('input[data-field]').forEach((inp) => {
          inp.addEventListener('change', () => {
            const f = inp.dataset.field;
            const val = parseFloat(inp.value);
            if (!Number.isNaN(val) && val >= 0) exObj[f] = f === 'WeightKg' ? E.round1(val) : Math.max(1, Math.round(val));
            saveAndRefresh();
          });
        });
        card.querySelectorAll('[data-wdelta]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const delta = parseFloat(btn.dataset.wdelta);
            exObj.WeightKg = Math.max(0, E.round1((exObj.WeightKg || 0) + delta));
            saveAndRefresh(`${exObj.ExerciseName}: ${exObj.WeightKg} kg`);
          });
        });
        const delBtn = card.querySelector('[data-del-ex]');
        if (delBtn) {
          delBtn.addEventListener('click', () => {
            session.Exercises = session.Exercises.filter((e) => e.Id !== exId);
            saveAndRefresh('Hareket silindi.');
          });
        }
      });

      const pushSets = (session.Exercises || []).filter((e) => ['Göğüs', 'Omuz', 'Arka Kol'].includes(e.MuscleGroup)).reduce((s, e) => s + (e.Sets || 0), 0);
      const pullSets = (session.Exercises || []).filter((e) => ['Sırt', 'Ön Kol'].includes(e.MuscleGroup)).reduce((s, e) => s + (e.Sets || 0), 0);
      $('WorkoutLiveFeedbackText').textContent = `Seans Özeti: ${pushSets} set İtiş • ${pullSets} set Çekiş • Toplam Hacim ${E.calcSessionVolume(session)} kg`;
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
      $('ExerciseHintText').textContent = `Son: ${lastLog.Sets}x${lastLog.Reps} @ ${lastLog.WeightKg}kg (PR: ${prWeight}kg • ${lastDate})`;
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

    for (let i = 0; i < startOffset; i++) {
      const empty = document.createElement('div');
      grid.appendChild(empty);
    }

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
          detailLines.push(`  • ${ex.ExerciseName}: ${ex.Sets}x${ex.Reps} @ ${ex.WeightKg} kg`);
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
            y: Math.max(...w.Exercises.filter((e) => e.ExerciseName === selEx).map((e) => e.WeightKg || 0))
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
    $('ProfAgeBox').value = p.Age;
    $('ProfHeightBox').value = p.HeightCm;
    $('ProfWeightBox').value = p.CurrentWeightKg;
    $('ProfTargetWeightBox').value = p.TargetWeightKg;
    $('ProfGoalCombo').value = p.GoalType;
    $('ProfWeeklyWorkoutsBox').value = p.WeeklyWorkoutGoal;
    $('ProfWaterBox').value = p.DailyWaterGoalMl;
    $('ProfCalBox').value = p.DailyCalorieGoal;
    $('ProfProtBox').value = p.DailyProteinGoal;
    $('ProfCarbBox').value = p.DailyCarbGoal;
    $('ProfFatBox').value = p.DailyFatGoal;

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

  // ==================== ONBOARDING ====================
  function showOnboarding() {
    const p = data.Profile;
    $('OnboardNameBox').value = p.Name;
    $('OnboardGenderCombo').value = p.Gender;
    $('OnboardAgeBox').value = p.Age;
    $('OnboardHeightBox').value = p.HeightCm;
    $('OnboardWeightBox').value = p.CurrentWeightKg;
    $('OnboardTargetWeightBox').value = p.TargetWeightKg;
    $('OnboardGoalCombo').value = p.GoalType;
    $('OnboardExperienceCombo').value = p.ExperienceLevel;
    $('OnboardLocationCombo').value = p.TrainingLocation;
    $('OnboardWeeklyDaysBox').value = p.WeeklyWorkoutGoal;
    $('OnboardSleepBox').value = p.AverageSleepHours;
    $('OnboardLifeStoryBox').value = p.LifeStory;
    $('OnboardFoodPrefBox').value = p.FoodPreferences;
    $('OnboardLimitationsBox').value = p.Limitations;
    setOnboardingStep(1);
    $('OnboardingModal').classList.remove('hidden');
  }

  function setOnboardingStep(step) {
    onboardingStep = E.clamp(step, 1, 2);
    $('OnboardStepBadge').textContent = `Adım ${onboardingStep} / 2`;
    $('OnboardStep1').classList.toggle('hidden', onboardingStep !== 1);
    $('OnboardStep2').classList.toggle('hidden', onboardingStep !== 2);
    $('OnboardBackBtn').classList.toggle('hidden', onboardingStep <= 1);
    $('OnboardNextBtn').classList.toggle('hidden', onboardingStep >= 2);
    $('OnboardFinishBtn').classList.toggle('hidden', onboardingStep !== 2);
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
        showToast('📋 Rapor panoya kopyalandı! Antigravity\'ye yapıştırabilirsin.');
      } catch {
        showToast('Rapor aşağıda oluşturuldu (Profil sekmesinden kopyalayabilirsin).');
      }
    };
    $('TopCopyReportBtn').addEventListener('click', copyReport);
    $('FbCopyReportBtn').addEventListener('click', copyReport);
    $('ProfCopyReportBtn').addEventListener('click', copyReport);

    $('DashQuickWaterBtn').addEventListener('click', () => adjustWater(E.toIsoDate(new Date()), 250));
    $('DashQuickWeightBtn').addEventListener('click', () => saveWeightForDate(E.toIsoDate(new Date()), $('DashQuickWeightBox').value, 'Hızlı tartı'));
    $('WorkoutQuickWeightBtn').addEventListener('click', () => saveWeightForDate(workoutDate, $('WorkoutQuickWeightBox').value, 'Spor günü tartısı'));

    $('OpenOnboardingDashBtn').addEventListener('click', showOnboarding);
    $('OpenOnboardingProfBtn').addEventListener('click', showOnboarding);

    $('OnboardBackBtn').addEventListener('click', () => setOnboardingStep(onboardingStep - 1));
    $('OnboardNextBtn').addEventListener('click', () => setOnboardingStep(onboardingStep + 1));
    $('OnboardSkipBtn').addEventListener('click', () => {
      data.Profile.OnboardingCompleted = true;
      data.Profile.CustomPlanSummary = data.Profile.CustomPlanSummary || E.buildCustomPlanSummary(data);
      $('OnboardingModal').classList.add('hidden');
      saveAndRefresh('Tanışma daha sonraya bırakıldı.');
    });
    $('OnboardFinishBtn').addEventListener('click', () => {
      const p = data.Profile;
      p.Name = $('OnboardNameBox').value.trim() || 'Sporcu';
      p.Gender = $('OnboardGenderCombo').value;
      p.Age = E.clamp(parseInt($('OnboardAgeBox').value, 10) || 22, 14, 90);
      p.HeightCm = E.clamp(parseFloat($('OnboardHeightBox').value) || 178, 120, 230);
      p.CurrentWeightKg = E.clamp(parseFloat($('OnboardWeightBox').value) || 75, 35, 250);
      p.TargetWeightKg = E.clamp(parseFloat($('OnboardTargetWeightBox').value) || 78, 35, 250);
      p.GoalType = $('OnboardGoalCombo').value;
      p.ExperienceLevel = $('OnboardExperienceCombo').value;
      p.TrainingLocation = $('OnboardLocationCombo').value;
      p.WeeklyWorkoutGoal = E.clamp(parseInt($('OnboardWeeklyDaysBox').value, 10) || 4, 1, 7);
      p.ActivityLevel = p.WeeklyWorkoutGoal <= 2 ? 'Hafif (Haftada 1-2 gün)' : p.WeeklyWorkoutGoal >= 6 ? 'Yoğun (Haftada 6+ gün)' : 'Orta (Haftada 3-5 gün)';
      p.AverageSleepHours = E.clamp(parseFloat($('OnboardSleepBox').value) || 7.5, 3, 14);
      p.LifeStory = $('OnboardLifeStoryBox').value.trim();
      p.FoodPreferences = $('OnboardFoodPrefBox').value.trim();
      p.Limitations = $('OnboardLimitationsBox').value.trim();

      const rec = E.calculateRecommendedMacros(p);
      p.DailyCalorieGoal = rec.calories;
      p.DailyProteinGoal = rec.protein;
      p.DailyCarbGoal = rec.carb;
      p.DailyFatGoal = rec.fat;
      p.DailyWaterGoalMl = rec.waterMl;
      p.OnboardingCompleted = true;
      p.CustomPlanSummary = E.buildCustomPlanSummary(data);

      if (data.WeightHistory.length === 0) {
        data.WeightHistory.push({ Date: E.toIsoDate(new Date()), WeightKg: p.CurrentWeightKg, Note: 'Başlangıç' });
      }
      $('OnboardingModal').classList.add('hidden');
      saveAndRefresh('Kişisel programın ve makro hedeflerin oluşturuldu!');
    });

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
    $('FoodPresetCombo').addEventListener('change', applySelectedPresetDefaults);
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
      $('SmartMixInputBox').value = cur ? `${cur} ${part}` : part;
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
      $('SmartMixNameBox').value = 'Akşam Öğünüm';
      $('SmartMixInputBox').value = '250 gr tavuk göğsü 150 gr pirinç pilavı 1 yemek kaşığı zeytinyağı';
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
      const foodName = custom || (lastParsedMix.items.length === 1 ? lastParsedMix.items[0].foodName : `${mealType} Karışımı (${lastParsedMix.items.length} malzeme)`);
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
      saveAndRefresh(`${n} malzeme ayrı ayrı eklendi.`);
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
    $('SaveGridChangesBtn').addEventListener('click', () => saveAndRefresh('Set, tekrar ve ağırlıklar kaydedildi!'));

    $('ExerciseNameSelect').innerHTML = (window.EXERCISE_PRESETS || []).map((e) => `<option value="${esc(e.name)}">${esc(e.name)}</option>`).join('');
    $('ExerciseNameSelect').addEventListener('change', updateExerciseHint);
    $('CustomExerciseNameInput').addEventListener('input', updateExerciseHint);

    $('AddExerciseBtn').addEventListener('click', () => {
      const name = $('CustomExerciseNameInput').value.trim() || $('ExerciseNameSelect').value;
      if (!name) return;
      const sets = Math.max(1, parseInt($('ExerciseSetsBox').value, 10) || 4);
      const reps = Math.max(1, parseInt($('ExerciseRepsBox').value, 10) || 10);
      const weight = Math.max(0, E.round1(parseFloat($('ExerciseWeightBox').value) || 0));
      const s = getOrCreateWorkoutSession(workoutDate, $('WorkoutTitleBox').value.trim() || 'Antrenman');
      s.IsRestDay = false;
      s.Exercises.push({ Id: E.newId(), ExerciseName: name, MuscleGroup: $('MuscleGroupCombo').value, Sets: sets, Reps: reps, WeightKg: weight });
      $('CustomExerciseNameInput').value = '';
      saveAndRefresh(`${name} eklendi!`);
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
      s.Exercises = (prev.Exercises || []).map((ex) => ({ ...ex, Id: E.newId() }));
      saveAndRefresh(`Önceki '${prev.Title}' (${prev.Date}) kopyalandı!`);
    });

    // Analytics
    $('CalPrevMonthBtn').addEventListener('click', () => { calMonth--; if (calMonth < 0) { calMonth = 11; calYear--; } renderCalendar(); });
    $('CalNextMonthBtn').addEventListener('click', () => { calMonth++; if (calMonth > 11) { calMonth = 0; calYear++; } renderCalendar(); });
    $('CalOpenWorkoutBtn').addEventListener('click', () => { workoutDate = selectedCalDate; switchTab('Workout'); refreshWorkout(); });
    $('CalOpenNutritionBtn').addEventListener('click', () => { nutritionDate = selectedCalDate; switchTab('Nutrition'); refreshNutrition(); });
    $('AnalyticsExerciseCombo').addEventListener('change', refreshAnalytics);

    // Profile & Backup
    const readProfInputs = () => {
      const weekly = E.clamp(parseInt($('ProfWeeklyWorkoutsBox').value, 10) || 4, 1, 7);
      return {
        ...data.Profile,
        Name: $('ProfNameBox').value.trim() || 'Sporcu',
        Age: E.clamp(parseInt($('ProfAgeBox').value, 10) || 22, 14, 90),
        HeightCm: E.clamp(parseFloat($('ProfHeightBox').value) || 178, 120, 230),
        CurrentWeightKg: E.clamp(parseFloat($('ProfWeightBox').value) || 75, 35, 250),
        TargetWeightKg: E.clamp(parseFloat($('ProfTargetWeightBox').value) || 78, 35, 250),
        GoalType: $('ProfGoalCombo').value,
        ActivityLevel: weekly <= 2 ? 'Hafif (Haftada 1-2 gün)' : weekly >= 6 ? 'Yoğun (Haftada 6+ gün)' : 'Orta (Haftada 3-5 gün)',
        WeeklyWorkoutGoal: weekly,
        DailyWaterGoalMl: E.clamp(parseInt($('ProfWaterBox').value, 10) || 3000, 1000, 8000),
        DailyCalorieGoal: E.clamp(parseInt($('ProfCalBox').value, 10) || 2500, 1000, 8000),
        DailyProteinGoal: E.clamp(parseInt($('ProfProtBox').value, 10) || 140, 30, 500),
        DailyCarbGoal: E.clamp(parseInt($('ProfCarbBox').value, 10) || 280, 20, 900),
        DailyFatGoal: E.clamp(parseInt($('ProfFatBox').value, 10) || 75, 20, 300)
      };
    };

    $('AutoCalcMacrosBtn').addEventListener('click', () => {
      const rec = E.calculateRecommendedMacros(readProfInputs());
      $('ProfCalBox').value = rec.calories;
      $('ProfProtBox').value = rec.protein;
      $('ProfCarbBox').value = rec.carb;
      $('ProfFatBox').value = rec.fat;
      $('ProfWaterBox').value = rec.waterMl;
      showToast('Makro önerisi hesaplandı (Kaydetmeyi unutma).');
    });

    $('SaveProfileBtn').addEventListener('click', () => {
      data.Profile = readProfInputs();
      data.Profile.CustomPlanSummary = E.buildCustomPlanSummary(data);
      saveAndRefresh('Profil ve hedefler kaydedildi!');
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
      if (!window.confirm('Telefondaki tüm kayıtların silinip sıfırlansın mı? (Varsayılan 4 rutin korunur)')) return;
      data = createEmptyData();
      saveAndRefresh('Veriler sıfırlandı.');
      showOnboarding();
    });
  }

  // ==================== INIT ====================
  bindEvents();
  refreshFoodPresetList();
  refreshAll();

  if (!data.Profile.OnboardingCompleted) {
    showOnboarding();
  }

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
})();
