// GymTakip v6.0 — Birebir Hesaplama, Türkçe Besin Çözümleyici & Analiz Motoru
window.GymEngine = (() => {
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const round1 = (v) => Math.round((Number(v) || 0) * 10) / 10;

  function toIsoDate(d) {
    const dt = d instanceof Date ? d : new Date();
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function addDaysIso(iso, deltaDays) {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + deltaDays);
    return toIsoDate(dt);
  }

  function formatTurkishDate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.toLocaleDateString('tr-TR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      weekday: 'long'
    });
  }

  function formatMonthYear(year, monthIndex) {
    const dt = new Date(year, monthIndex, 1);
    const text = dt.toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function newId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, '');
    return 'id_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  }

  function foldTurkish(text) {
    if (!text) return '';
    return String(text)
      .toLocaleLowerCase('tr-TR')
      .replace(/ğ/g, 'g')
      .replace(/ü/g, 'u')
      .replace(/ş/g, 's')
      .replace(/ı/g, 'i')
      .replace(/i̇/g, 'i')
      .replace(/ö/g, 'o')
      .replace(/ç/g, 'c')
      .trim();
  }

  function convertUnitToGrams(food, amount, unit) {
    switch (unit) {
      case 'g': return amount;
      case 'kg': return amount * 1000.0;
      case 'ml': return amount;
      case 'lt': return amount * 1000.0;
      case 'adet': return amount * (food.gramsPerPiece > 0 ? food.gramsPerPiece : (food.gramsPerPortion > 0 ? food.gramsPerPortion : 100));
      case 'yemek kaşığı': return amount * (food.gramsPerTablespoon > 0 ? food.gramsPerTablespoon : 15);
      case 'tatlı kaşığı': return amount * (food.gramsPerTeaspoon > 0 ? food.gramsPerTeaspoon : 6);
      case 'çay kaşığı': return amount * (food.gramsPerTeaSmallSpoon > 0 ? food.gramsPerTeaSmallSpoon : 3);
      case 'su bardağı': return amount * (food.gramsPerCup > 0 ? food.gramsPerCup : 200);
      case 'dilim': return amount * (food.gramsPerSlice > 0 ? food.gramsPerSlice : 30);
      case 'ölçek': return amount * (food.gramsPerScoop > 0 ? food.gramsPerScoop : 30);
      case 'kase': return amount * (food.gramsPerBowl > 0 ? food.gramsPerBowl : 220);
      case 'porsiyon': return amount * (food.gramsPerPortion > 0 ? food.gramsPerPortion : 200);
      case 'kutu': return amount * (food.gramsPerPack > 0 ? food.gramsPerPack : 110);
      case 'avuç': return amount * (food.gramsPerHandful > 0 ? food.gramsPerHandful : 25);
      default: return amount * 100.0;
    }
  }

  function toFoodPresets() {
    return (window.FOOD_DATABASE || []).map((f) => {
      const grams = convertUnitToGrams(f, f.defaultAmount, f.defaultUnit);
      const factor = grams / 100.0;
      return {
        Name: f.name,
        Category: f.category,
        UnitLabel: f.defaultUnit,
        BaseAmount: f.defaultAmount,
        Calories: Math.round(f.caloriesPer100 * factor),
        ProteinG: round1(f.proteinPer100 * factor),
        CarbG: round1(f.carbPer100 * factor),
        FatG: round1(f.fatPer100 * factor),
        IsCustom: false,
        SearchKeywords: (f.aliases || []).join(' ')
      };
    });
  }

  // ==================== TURKISH MEAL PARSER ====================
  const UNIT_PATTERNS = [
    ['yemek kasigi', 'yemek kaşığı'],
    ['corba kasigi', 'yemek kaşığı'],
    ['y.k.', 'yemek kaşığı'],
    ['y.k', 'yemek kaşığı'],
    ['yk', 'yemek kaşığı'],
    ['tatli kasigi', 'tatlı kaşığı'],
    ['t.k.', 'tatlı kaşığı'],
    ['t.k', 'tatlı kaşığı'],
    ['tk', 'tatlı kaşığı'],
    ['cay kasigi', 'çay kaşığı'],
    ['c.k.', 'çay kaşığı'],
    ['ck', 'çay kaşığı'],
    ['su bardagi', 'su bardağı'],
    ['bardak', 'su bardağı'],
    ['fincan', 'su bardağı'],
    ['kupa', 'su bardağı'],
    ['kasik', 'yemek kaşığı'],
    ['kilogram', 'kg'],
    ['kilo', 'kg'],
    ['kg', 'kg'],
    ['mililitre', 'ml'],
    ['ml', 'ml'],
    ['litre', 'lt'],
    ['lt', 'lt'],
    ['gram', 'g'],
    ['gr', 'g'],
    ['g', 'g'],
    ['adet', 'adet'],
    ['tane', 'adet'],
    ['dilim', 'dilim'],
    ['olcek', 'ölçek'],
    ['scoop', 'ölçek'],
    ['porsiyon', 'porsiyon'],
    ['tabak', 'porsiyon'],
    ['kase', 'kase'],
    ['kutu', 'kutu'],
    ['paket', 'kutu'],
    ['sise', 'kutu'],
    ['avuc', 'avuç']
  ];

  const FILLER_WORDS = new Set([
    'da', 'de', 'ta', 'te', 've', 'ile', 'biraz', 'kadar', 'daha',
    'karistirip', 'karistirdim', 'yedim', 'ictim', 'sabah', 'oglen',
    'ogle', 'aksam', 'bu', 'bunlari', 'tane', 'olacak', 'sekilde', 'birlikte'
  ]);

  function normalizeNumberWords(input) {
    let s = String(input || '').toLocaleLowerCase('tr-TR');
    s = s.replace(/(?<![\p{L}\d])1\s+buçuk(?![\p{L}\d])/gu, '1.5');
    s = s.replace(/(?<![\p{L}\d])bir\s+buçuk(?![\p{L}\d])/gu, '1.5');
    s = s.replace(/(?<![\p{L}\d])2\s+buçuk(?![\p{L}\d])/gu, '2.5');
    s = s.replace(/(?<![\p{L}\d])iki\s+buçuk(?![\p{L}\d])/gu, '2.5');
    s = s.replace(/(?<![\p{L}\d])yarım(?![\p{L}\d])/gu, '0.5');
    s = s.replace(/(?<![\p{L}\d])yarim(?![\p{L}\d])/gu, '0.5');
    s = s.replace(/(?<![\p{L}\d])çeyrek(?![\p{L}\d])/gu, '0.25');
    s = s.replace(/(?<![\p{L}\d])ceyrek(?![\p{L}\d])/gu, '0.25');
    s = s.replace(/(?<![\p{L}\d])bir(?=\s+(?:yemek|tatlı|tatli|çay|cay|su|adet|dilim|ölçek|olcek|porsiyon|kase|kutu|avuç|avuc|fincan|kupa|şişe|sise|paket|muz|yumurta|elma|lahmacun|simit|tost|döner|doner|tantuni|mocha|latte|kahve|bar|waspco|cappuccino|americano|soda|kola|gofret|cips|börek|borek|poğaça|pogaca|açma|acma|kruvasan|waffle|pankek|baklava|dondurma|kumpir))/gu, '1');
    s = s.replace(/(?<![\p{L}\d])iki(?=\s+)/gu, '2');
    s = s.replace(/(?<![\p{L}\d])üç(?=\s+)/gu, '3');
    s = s.replace(/(?<![\p{L}\d])dört(?=\s+)/gu, '4');
    s = s.replace(/(?<![\p{L}\d])beş(?=\s+)/gu, '5');
    return s;
  }

  function matchCustomFood(foldedQuery, customFoods) {
    let best = null;
    let bestScore = 0;
    for (const cf of customFoods) {
      const cfFold = foldTurkish(cf.Name);
      let score = 0;
      if (cfFold === foldedQuery) score = 1000;
      else if (cfFold.includes(foldedQuery) || foldedQuery.includes(cfFold)) {
        score = 500 + Math.min(cfFold.length, foldedQuery.length);
      }
      if (score > bestScore) {
        bestScore = score;
        best = cf;
      }
    }
    return best;
  }

  function matchBuiltInFood(foldedQuery, queryTokens, foods) {
    let best = null;
    let bestScore = 0;

    for (const food of foods) {
      let foodScore = 0;
      const candidates = [...(food.aliases || []), food.name];

      for (const rawAlias of candidates) {
        const alias = foldTurkish(rawAlias);
        if (!alias) continue;

        if (alias === foldedQuery) {
          foodScore = Math.max(foodScore, 1000 + alias.length);
        } else if (foldedQuery.includes(alias)) {
          foodScore = Math.max(foodScore, 700 + alias.length);
        } else if (alias.includes(foldedQuery) && foldedQuery.length >= 3) {
          foodScore = Math.max(foodScore, 550 + foldedQuery.length);
        } else {
          const aliasTokens = alias.split(' ').filter(Boolean);
          const matched = queryTokens.filter((qt) => qt.length >= 3 && aliasTokens.some((at) => at === qt || at.startsWith(qt))).length;
          if (matched > 0) {
            const score = matched * 220 - Math.abs(aliasTokens.length - queryTokens.length) * 15;
            foodScore = Math.max(foodScore, score);
          }
        }
      }

      if (foodScore > bestScore) {
        bestScore = foodScore;
        best = food;
      }
    }
    return bestScore >= 200 ? best : null;
  }

  function parseTurkishMeal(rawInput, foods = window.FOOD_DATABASE || [], customFoods = []) {
    const items = [];
    const unmatchedParts = [];
    if (!rawInput || !rawInput.trim()) {
      return { items, unmatchedParts, totalCalories: 0, totalProteinG: 0, totalCarbG: 0, totalFatG: 0, summaryPortionText: '' };
    }

    const normalized = normalizeNumberWords(rawInput.trim());
    const primaryChunks = normalized.split(/[\r\n+;,]+/).filter((x) => x.trim());
    const segments = [];

    for (const chunk of primaryChunks) {
      const split = chunk.trim().split(/(?<![\p{L}\d.,])(?=\d+(?:[.,]\d+)?(?:\s|[\p{L}]))/gu);
      for (const s of split) {
        if (s && s.trim()) segments.push(s.trim());
      }
    }

    for (const seg of segments) {
      let work = seg.trim();
      if (!work) continue;

      let explicitAmount = null;
      const numMatch = work.match(/^(\d+(?:[.,]\d+)?)/);
      if (numMatch) {
        const val = parseFloat(numMatch[1].replace(',', '.'));
        if (!Number.isNaN(val) && val > 0) {
          explicitAmount = val;
          work = work.slice(numMatch[0].length).trim();
        }
      }

      let folded = foldTurkish(work);
      let unit = '';
      for (const [pattern, canonical] of UNIT_PATTERNS) {
        if (folded === pattern || folded.startsWith(pattern + ' ')) {
          unit = canonical;
          folded = folded.length === pattern.length ? '' : folded.slice(pattern.length + 1).trim();
          break;
        }
      }

      const tokens = folded
        .split(/[\s\-:()]+/)
        .filter((t) => t && !FILLER_WORDS.has(t));

      const query = tokens.join(' ').trim();
      if (!query) continue;

      const customMatch = matchCustomFood(query, customFoods || []);
      if (customMatch) {
        const amount = explicitAmount ?? customMatch.BaseAmount;
        const effectiveUnit = unit || customMatch.UnitLabel;
        const factor = amount / Math.max(0.01, customMatch.BaseAmount);
        items.push({
          foodName: customMatch.Name,
          quantityText: `${Number(amount.toFixed(2))} ${effectiveUnit}`,
          estimatedGrams: round1(amount * 100),
          calories: Math.round(customMatch.Calories * factor),
          proteinG: round1(customMatch.ProteinG * factor),
          carbG: round1(customMatch.CarbG * factor),
          fatG: round1(customMatch.FatG * factor)
        });
        continue;
      }

      const foodMatch = matchBuiltInFood(query, tokens, foods);
      if (!foodMatch) {
        unmatchedParts.push(seg.trim());
        continue;
      }

      const finalAmount = explicitAmount ?? foodMatch.defaultAmount;
      let finalUnit = unit;
      if (!finalUnit) {
        finalUnit = (explicitAmount !== null && explicitAmount >= 25 && foodMatch.defaultUnit === 'g')
          ? 'g'
          : foodMatch.defaultUnit;
      }

      const grams = convertUnitToGrams(foodMatch, finalAmount, finalUnit);
      const ratio = grams / 100.0;

      items.push({
        foodName: foodMatch.name,
        quantityText: `${Number(finalAmount.toFixed(2))} ${finalUnit}`,
        estimatedGrams: round1(grams),
        calories: Math.round(foodMatch.caloriesPer100 * ratio),
        proteinG: round1(foodMatch.proteinPer100 * ratio),
        carbG: round1(foodMatch.carbPer100 * ratio),
        fatG: round1(foodMatch.fatPer100 * ratio)
      });
    }

    return {
      items,
      unmatchedParts,
      totalCalories: items.reduce((s, i) => s + i.calories, 0),
      totalProteinG: round1(items.reduce((s, i) => s + i.proteinG, 0)),
      totalCarbG: round1(items.reduce((s, i) => s + i.carbG, 0)),
      totalFatG: round1(items.reduce((s, i) => s + i.fatG, 0)),
      summaryPortionText: items.map((i) => `${i.quantityText} ${i.foodName}`).join(', ')
    };
  }

  // ==================== ANALYTICS ====================
  function calcExerciseVolume(e) {
    return round1((Number(e.Sets) || 0) * (Number(e.Reps) || 0) * (Number(e.WeightKg) || 0));
  }

  function calcEstimated1RM(e) {
    const w = Number(e.WeightKg) || 0;
    const r = Number(e.Reps) || 0;
    return w > 0 ? round1(w * (1.0 + r / 30.0)) : 0;
  }

  function calcSessionVolume(w) {
    return round1((w.Exercises || []).reduce((s, e) => s + calcExerciseVolume(e), 0));
  }

  function calcSessionSets(w) {
    return (w.Exercises || []).reduce((s, e) => s + (Number(e.Sets) || 0), 0);
  }

  function getDailySummary(data, dateIso) {
    const meals = (data.Meals || []).filter((m) => m.Date === dateIso);
    const workouts = (data.Workouts || []).filter((w) => w.Date === dateIso);
    const activeWorkouts = workouts.filter((w) => !w.IsRestDay);
    const water = (data.WaterLogs || []).filter((w) => w.Date === dateIso).reduce((s, w) => s + (w.AmountMl || 0), 0);

    return {
      date: dateIso,
      calories: meals.reduce((s, m) => s + (m.Calories || 0), 0),
      proteinG: round1(meals.reduce((s, m) => s + (m.ProteinG || 0), 0)),
      carbG: round1(meals.reduce((s, m) => s + (m.CarbG || 0), 0)),
      fatG: round1(meals.reduce((s, m) => s + (m.FatG || 0), 0)),
      waterMl: water,
      hasWorkout: activeWorkouts.length > 0,
      workoutTitle: workouts.length > 0 ? workouts.map((w) => w.Title).join(' + ') : '',
      workoutVolume: round1(activeWorkouts.reduce((s, w) => s + calcSessionVolume(w), 0)),
      workoutSets: activeWorkouts.reduce((s, w) => s + calcSessionSets(w), 0)
    };
  }

  function getWeekBounds(refIso) {
    const [y, m, d] = refIso.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const day = dt.getDay(); // 0=Sun .. 6=Sat
    const diff = day === 0 ? 6 : day - 1;
    const monday = new Date(dt);
    monday.setDate(dt.getDate() - diff);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return { startIso: toIsoDate(monday), endIso: toIsoDate(sunday), monday };
  }

  function getWeeklyWorkoutCount(data, refIso) {
    const { startIso, endIso } = getWeekBounds(refIso);
    const dates = new Set(
      (data.Workouts || [])
        .filter((w) => !w.IsRestDay && w.Date >= startIso && w.Date <= endIso)
        .map((w) => w.Date)
    );
    return dates.size;
  }

  function getWeeklyRestDayCount(data, refIso) {
    const { startIso, endIso } = getWeekBounds(refIso);
    const dates = new Set(
      (data.Workouts || [])
        .filter((w) => w.IsRestDay && w.Date >= startIso && w.Date <= endIso)
        .map((w) => w.Date)
    );
    return dates.size;
  }

  function getActiveStreakDays(data, refIso) {
    const activeDates = new Set([
      ...(data.Workouts || []).map((w) => w.Date),
      ...(data.Meals || []).map((m) => m.Date)
    ]);
    if (activeDates.size === 0) return 0;
    let cursor = refIso;
    if (!activeDates.has(cursor)) cursor = addDaysIso(cursor, -1);
    let streak = 0;
    while (activeDates.has(cursor)) {
      streak++;
      cursor = addDaysIso(cursor, -1);
    }
    return streak;
  }

  function getPersonalRecords(data) {
    const map = new Map();
    for (const w of (data.Workouts || []).filter((x) => !x.IsRestDay)) {
      for (const ex of (w.Exercises || [])) {
        const name = (ex.ExerciseName || '').trim();
        if (!name) continue;
        const key = name.toLocaleLowerCase('tr-TR');
        if (!map.has(key)) map.set(key, []);
        map.get(key).push({ date: w.Date, ex });
      }
    }

    const prs = [];
    for (const entries of map.values()) {
      entries.sort((a, b) => b.date.localeCompare(a.date));
      const bestWeight = Math.max(...entries.map((x) => x.ex.WeightKg || 0));
      const best1RM = Math.max(...entries.map((x) => calcEstimated1RM(x.ex)));
      const bestVol = Math.max(...entries.map((x) => calcExerciseVolume(x.ex)));
      const distinctDates = new Set(entries.map((x) => x.date));
      prs.push({
        exerciseName: entries[0].ex.ExerciseName.trim(),
        muscleGroup: entries[0].ex.MuscleGroup,
        maxWeightKg: bestWeight,
        best1RM,
        bestEntryVolume: bestVol,
        lastDate: entries[0].date,
        sessionCount: distinctDates.size
      });
    }
    return prs.sort((a, b) => (b.maxWeightKg - a.maxWeightKg) || a.exerciseName.localeCompare(b.exerciseName, 'tr-TR'));
  }

  function getLastExercisePerformance(data, exerciseName) {
    if (!exerciseName || !exerciseName.trim()) return { lastLog: null, lastDate: null, prWeight: 0 };
    const target = exerciseName.trim().toLocaleLowerCase('tr-TR');
    const matches = (data.Workouts || [])
      .filter((w) => !w.IsRestDay)
      .sort((a, b) => b.Date.localeCompare(a.Date))
      .flatMap((w) =>
        (w.Exercises || [])
          .filter((e) => (e.ExerciseName || '').trim().toLocaleLowerCase('tr-TR') === target)
          .map((e) => ({ date: w.Date, log: e }))
      );
    if (matches.length === 0) return { lastLog: null, lastDate: null, prWeight: 0 };
    return {
      lastLog: matches[0].log,
      lastDate: matches[0].date,
      prWeight: Math.max(...matches.map((m) => m.log.WeightKg || 0))
    };
  }

  function createTemplateExercisesWithLastWeights(data, splitKey) {
    const tpl = (window.WORKOUT_SPLIT_TEMPLATES || {})[splitKey] || [];
    return tpl.map((item) => {
      const { lastLog } = getLastExercisePerformance(data, item.exerciseName);
      return {
        Id: newId(),
        ExerciseName: item.exerciseName,
        MuscleGroup: item.muscleGroup,
        Sets: lastLog && lastLog.Sets > 0 ? lastLog.Sets : item.defaultSets,
        Reps: lastLog && lastLog.Reps > 0 ? lastLog.Reps : item.defaultReps,
        WeightKg: lastLog ? (lastLog.WeightKg || 0) : 0
      };
    });
  }

  function calculateRecommendedMacros(p) {
    const weight = clamp(Number(p.CurrentWeightKg) || 75, 35, 250);
    const height = clamp(Number(p.HeightCm) || 178, 120, 230);
    const age = clamp(Number(p.Age) || 22, 14, 90);
    const bmr = p.Gender === 'Kadın'
      ? (10 * weight) + (6.25 * height) - (5 * age) - 161
      : (10 * weight) + (6.25 * height) - (5 * age) + 5;

    const act = p.ActivityLevel || '';
    const mult = act.includes('Hafif') ? 1.375 : act.includes('Yoğun') ? 1.725 : 1.55;
    const tdee = bmr * mult;

    const goal = p.GoalType || '';
    const goalDelta = goal.includes('Bulk') ? 300 : goal.includes('Cut') ? -400 : goal.includes('Güç') ? 150 : 0;

    const calories = Math.max(1400, Math.round((tdee + goalDelta) / 25.0) * 25);
    const protein = Math.round(weight * 1.75);
    const fat = Math.round(weight * 0.85);
    const remainingCal = Math.max(200, calories - (protein * 4 + fat * 9));
    const carb = Math.round(remainingCal / 4.0);
    const waterMl = clamp(Math.round((weight * 35.0) / 100.0) * 100, 2000, 4500);
    return { calories, protein, carb, fat, waterMl };
  }

  function buildCustomPlanSummary(data) {
    const p = data.Profile;
    const lines = [
      `🎯 ${p.Name} İçin Kişisel Program (${p.GoalType})`,
      `• Yer & Seviye: ${p.TrainingLocation} • ${p.ExperienceLevel}`,
      `• Günlük Makro Hedefi: ${p.DailyCalorieGoal} kcal | Protein: ${p.DailyProteinGoal}g | Karb: ${p.DailyCarbGoal}g | Yağ: ${p.DailyFatGoal}g | Su: ${p.DailyWaterGoalMl} ml`,
      '',
      '🏋️ İtiş / Çekiş / Üst Vücut Yapısı:',
      '• İtiş Günü: Chest Press, Pec Deck Fly, Shoulder Press, Lateral Raise, Halatlı Arka Kol',
      '• Çekiş Günü: Lat Pulldown, Seated Cable Row, Halatlı Sırt (Rope Pullover), Ters Pec Deck Fly, Hammer Curl, Dumbbell Curl',
      '• Üst Vücut Günü: İtiş + Çekiş kombinasyonu | Dinlenme günleri: ☕ OFF',
      '',
      `🥗 Beslenme: Günlük rutin öğünlerini tek tıkla girip ekstra yediklerini üzerine ekleyebilirsin (Hedef protein ~${p.DailyProteinGoal}g).`
    ];
    return lines.join('\n');
  }

  function calculateDailyScore(data, refIso) {
    const summary = getDailySummary(data, refIso);
    const p = data.Profile;
    const calGoal = Math.max(1, p.DailyCalorieGoal);
    const protGoal = Math.max(1, p.DailyProteinGoal);
    const waterGoal = Math.max(1, p.DailyWaterGoalMl);
    const weeklyGoal = Math.max(1, p.WeeklyWorkoutGoal);

    let calScore = 0;
    if (summary.calories > 0) {
      const ratio = summary.calories / calGoal;
      if (ratio >= 0.85 && ratio <= 1.12) calScore = 30;
      else if (ratio < 0.85) calScore = Math.round(30 * clamp(ratio / 0.85, 0, 1));
      else calScore = Math.round(Math.max(8, 30 - (ratio - 1.12) * 60));
    }

    const protScore = Math.round(35 * clamp(summary.proteinG / protGoal, 0, 1));
    const waterScore = Math.round(15 * clamp(summary.waterMl / waterGoal, 0, 1));
    const weeklyWorkouts = getWeeklyWorkoutCount(data, refIso);
    const workoutScore = Math.round(20 * clamp(weeklyWorkouts / weeklyGoal, 0, 1));
    const total = clamp(calScore + protScore + waterScore + workoutScore, 0, 100);

    const grade = total >= 90 ? 'A+' : total >= 80 ? 'A' : total >= 65 ? 'B' : total >= 45 ? 'C' : 'D';
    const headline = total >= 90
      ? 'Efsane Gün! Hem beslenme hem antrenman disiplinin tam yerinde.'
      : total >= 80
        ? 'Harika Gidiyorsun — hedeflerle çok uyumlu bir gün.'
        : total >= 60
          ? 'Güzel İlerleme — kalan protein veya su hedefini kapatırsan süper olacak.'
          : total >= 35
            ? 'Gün Devam Ediyor — akşam öğünü ve su ile skoru rahatça yükseltebilirsin.'
            : 'Yeni Başlangıç — ilk öğününü, suyunu veya antrenmanını girerek skoru başlat.';

    return {
      totalScore: total,
      grade,
      headline,
      calorieScore: calScore,
      proteinScore: protScore,
      waterScore,
      workoutScore,
      summaryNote: `Kalori: ${calScore}/30 • Protein: ${protScore}/35 • Su: ${waterScore}/15 • Haftalık Spor: ${workoutScore}/20`
    };
  }

  function generateCoachFeedback(data, refIso) {
    const list = [];
    const summaryToday = getDailySummary(data, refIso);
    const p = data.Profile;

    if ((data.Workouts || []).length === 0 && (data.Meals || []).length === 0) {
      list.push({
        category: 'Başlangıç',
        title: 'İlk Kaydını Oluştur',
        message: 'Beslenme sekmesinden günlük rutin yemeklerini tek tıkla kaydet, Antrenman sekmesinden de İtiş / Çekiş / Üst Vücut gününü seçerek başla. Kayıt girdikçe burada kapsamlı geri dönütler göreceksin.',
        severity: 'Info'
      });
      return list;
    }

    const remCal = p.DailyCalorieGoal - summaryToday.calories;
    const remProt = round1(p.DailyProteinGoal - summaryToday.proteinG);

    if (summaryToday.calories === 0) {
      list.push({
        category: 'Bugünkü Beslenme',
        title: 'Bugün Henüz Öğün Girilmedi',
        message: `Bugünkü hedefin ${p.DailyCalorieGoal} kcal ve ${p.DailyProteinGoal} g protein. Beslenme sekmesinden rutin öğünlerini tek tıkla ekleyebilirsin.`,
        severity: 'Info'
      });
    } else {
      if (remProt > 15) {
        list.push({
          category: 'Protein Takibi',
          title: `Protein Hedefine ${remProt} g Kaldı`,
          message: `Bugün ${summaryToday.proteinG} / ${p.DailyProteinGoal} g protein ve ${summaryToday.calories} kcal aldın. Kalan ${remCal} kcal içinde ~${remProt} g daha protein (örn. ${Math.ceil(remProt / 0.31)} g tavuk göğsü) hedefle.`,
          severity: remCal < 150 ? 'Warning' : 'Info'
        });
      } else {
        list.push({
          category: 'Protein Takibi',
          title: 'Günlük Protein Hedefin Tamamlandı!',
          message: `Bugün ${summaryToday.proteinG} g protein aldın (hedef: ${p.DailyProteinGoal} g). Kalan kalori bütçen: ${remCal} kcal.`,
          severity: 'Good'
        });
      }

      if (summaryToday.fatG > p.DailyFatGoal * 1.2) {
        list.push({
          category: 'Makro Dengesi',
          title: 'Bugünkü Yağ Alımı Hedefin Üstünde',
          message: `Bugün ${summaryToday.fatG} g yağ aldın (hedef: ${p.DailyFatGoal} g). Günün kalanında daha yağsız protein kaynaklarına (tavuk göğsü, lor, ton balığı) yönelebilirsin.`,
          severity: 'Warning'
        });
      }
    }

    if (summaryToday.waterMl >= p.DailyWaterGoalMl) {
      list.push({
        category: 'Su Tüketimi',
        title: `Günlük Su Hedefine Ulaştın (${summaryToday.waterMl} ml)`,
        message: 'Hidrasyon seviyen antrenman verimi ve kas toparlanması için harika!',
        severity: 'Good'
      });
    } else if (summaryToday.waterMl < p.DailyWaterGoalMl * 0.5 && new Date().getHours() >= 14) {
      list.push({
        category: 'Su Tüketimi',
        title: `Su Hedefinin Yarısının Altındasın (${summaryToday.waterMl} ml)`,
        message: `Günlük hedefin ${p.DailyWaterGoalMl} ml. Performans ve toparlanma için gün bitmeden ${p.DailyWaterGoalMl - summaryToday.waterMl} ml daha su içmeye çalış.`,
        severity: 'Warning'
      });
    } else if (summaryToday.waterMl > 0) {
      list.push({
        category: 'Su Tüketimi',
        title: `Su Takibi Devam Ediyor (${summaryToday.waterMl} / ${p.DailyWaterGoalMl} ml)`,
        message: `Hedefe ${p.DailyWaterGoalMl - summaryToday.waterMl} ml kaldı. Antrenman sırasında su içmeyi unutma.`,
        severity: 'Info'
      });
    }

    const start7Iso = addDaysIso(refIso, -6);
    const byDate = new Map();
    for (const m of (data.Meals || []).filter((x) => x.Date >= start7Iso && x.Date <= refIso)) {
      if (!byDate.has(m.Date)) byDate.set(m.Date, { cal: 0, prot: 0 });
      const row = byDate.get(m.Date);
      row.cal += m.Calories || 0;
      row.prot += m.ProteinG || 0;
    }
    const recentDays = [...byDate.values()];
    if (recentDays.length >= 2) {
      const avgCal = recentDays.reduce((s, d) => s + d.cal, 0) / recentDays.length;
      const avgProt = recentDays.reduce((s, d) => s + d.prot, 0) / recentDays.length;
      const protRatio = p.DailyProteinGoal > 0 ? avgProt / p.DailyProteinGoal : 1;
      const calDiff = Math.round(avgCal - p.DailyCalorieGoal);
      if (protRatio < 0.85) {
        list.push({
          category: '7 Günlük Beslenme',
          title: `Protein Ortalaman Düşük (${round1(avgProt)} g / gün)`,
          message: `Son ${recentDays.length} günde ortalama ${Math.round(avgCal)} kcal ve ${round1(avgProt)} g protein aldın (hedef: ${p.DailyProteinGoal} g). Rutin öğünlerine 1 ölçek whey veya +100 g tavuk/lor eklemek açığı kapatır.`,
          severity: 'Warning'
        });
      } else {
        list.push({
          category: '7 Günlük Beslenme',
          title: `Haftalık Beslenme İstikrarın İyi (${Math.round(avgCal)} kcal • ${round1(avgProt)}g P)`,
          message: `Son ${recentDays.length} günde hedefine (${p.DailyCalorieGoal} kcal) günlük ortalama ${calDiff >= 0 ? '+' : ''}${calDiff} kcal sapmayla ilerliyorsun.`,
          severity: Math.abs(calDiff) <= 250 ? 'Good' : 'Info'
        });
      }
    }

    const weeklyWorkouts = getWeeklyWorkoutCount(data, refIso);
    const weeklyOffs = getWeeklyRestDayCount(data, refIso);
    const weeklyGoal = Math.max(1, p.WeeklyWorkoutGoal);
    if (weeklyWorkouts >= weeklyGoal) {
      list.push({
        category: 'Haftalık Spor',
        title: `Haftalık Antrenman Hedefi Tamam (${weeklyWorkouts}/${weeklyGoal} gün)`,
        message: `Bu hafta ${weeklyWorkouts} antrenman ve ${weeklyOffs} OFF günü kaydettin. Kasların büyümesi ve sinir sisteminin dinlenmesi için OFF günlerini korumayı ihmal etme.`,
        severity: 'Good'
      });
    } else {
      list.push({
        category: 'Haftalık Spor',
        title: `Bu Hafta ${weeklyWorkouts}/${weeklyGoal} Antrenman (${weeklyOffs} OFF)`,
        message: `Haftalık hedefini tamamlamak için ${weeklyGoal - weeklyWorkouts} antrenman günün kaldı. Tek tıkla İtiş, Çekiş veya Üst Vücut gününü girebilirsin.`,
        severity: 'Info'
      });
    }

    let consecutiveGymDays = 0;
    for (let i = 0; i < 7; i++) {
      const iso = addDaysIso(refIso, -i);
      const w = (data.Workouts || []).find((x) => x.Date === iso);
      if (w && !w.IsRestDay) consecutiveGymDays++;
      else break;
    }
    if (consecutiveGymDays >= 5) {
      list.push({
        category: 'Dinlenme Uyarısı',
        title: `${consecutiveGymDays} Gündür Aralıksız Antrenman Yapıyorsun`,
        message: 'Yorgunluk birikmesini önlemek için yarını ☕ OFF (Dinlenme Günü) olarak işaretlemen performansını artırabilir.',
        severity: 'Warning'
      });
    }

    const start14Iso = addDaysIso(refIso, -13);
    const recentExercises = (data.Workouts || [])
      .filter((w) => !w.IsRestDay && w.Date >= start14Iso)
      .flatMap((w) => w.Exercises || []);

    if (recentExercises.length >= 6) {
      const pushSets = recentExercises
        .filter((e) => ['Göğüs', 'Omuz', 'Arka Kol'].includes(e.MuscleGroup))
        .reduce((s, e) => s + (e.Sets || 0), 0);
      const pullSets = recentExercises
        .filter((e) => ['Sırt', 'Ön Kol'].includes(e.MuscleGroup))
        .reduce((s, e) => s + (e.Sets || 0), 0);

      if (pushSets > 0 && pullSets === 0) {
        list.push({ category: 'İtiş / Çekiş Dengesi', title: `Son 14 Günde Henüz Çekiş Günü Yok (${pushSets} İtiş seti)`, message: "Omuz sağlığı ve sırt gelişimi için sıradaki antrenmanda '💪 Çekiş Günü' eklemeni öneririm.", severity: 'Warning' });
      } else if (pullSets > 0 && pushSets === 0) {
        list.push({ category: 'İtiş / Çekiş Dengesi', title: `Son 14 Günde Henüz İtiş Günü Yok (${pullSets} Çekiş seti)`, message: "Dengeli üst vücut gelişimi için sıradaki antrenmanda '🔥 İtiş Günü' ekleyebilirsin.", severity: 'Info' });
      } else if (pushSets > 0 && pullSets > 0) {
        if (pushSets > pullSets * 1.45) {
          list.push({ category: 'İtiş / Çekiş Dengesi', title: `İtiş Hacmi Çekişten Yüksek (${pushSets} vs ${pullSets} set)`, message: 'Son 14 günde itiş setlerin çekişten belirgin fazla. Omuz sağlığı ve postür için bir sonraki antrenmanda Çekiş gününe ağırlık vermen iyi olur.', severity: 'Warning' });
        } else if (pullSets > pushSets * 1.45) {
          list.push({ category: 'İtiş / Çekiş Dengesi', title: `Çekiş Hacmi İtişten Yüksek (${pullSets} vs ${pushSets} set)`, message: 'Sırt ve ön kol hacmin çok iyi; denge için sıradaki seansa İtiş veya Üst Vücut günü planlayabilirsin.', severity: 'Info' });
        } else {
          list.push({ category: 'İtiş / Çekiş Dengesi', title: `İtiş ve Çekiş Dengen Mükemmel (${pushSets} vs ${pullSets} set)`, message: 'Son 2 haftada göğüs/omuz/arka kol ile sırt/ön kol hacmini dengeli götürüyorsun.', severity: 'Good' });
        }
      }
    }

    const exMap = new Map();
    for (const w of (data.Workouts || []).filter((x) => !x.IsRestDay).sort((a, b) => a.Date.localeCompare(b.Date))) {
      for (const ex of (w.Exercises || [])) {
        if (!ex.ExerciseName || (ex.WeightKg || 0) <= 0) continue;
        const key = ex.ExerciseName.trim().toLocaleLowerCase('tr-TR');
        if (!exMap.has(key)) exMap.set(key, []);
        exMap.get(key).push({ date: w.Date, ex });
      }
    }
    const progressed = [];
    const plateaued = [];
    for (const rows of exMap.values()) {
      const byD = new Map();
      for (const r of rows) {
        if (!byD.has(r.date)) byD.set(r.date, []);
        byD.get(r.date).push(r.ex);
      }
      const sessions = [...byD.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([date, listEx]) => ({
          date,
          maxW: Math.max(...listEx.map((x) => x.WeightKg || 0)),
          vol: listEx.reduce((s, x) => s + calcExerciseVolume(x), 0)
        }));
      if (sessions.length < 2) continue;
      const prev = sessions[sessions.length - 2];
      const last = sessions[sessions.length - 1];
      const name = rows[0].ex.ExerciseName;
      if (last.maxW > prev.maxW || last.vol > prev.vol * 1.03) {
        progressed.push(`${name} (${prev.maxW}→${last.maxW} kg)`);
      } else if (sessions.length >= 3 && last.maxW <= prev.maxW && prev.maxW <= sessions[sessions.length - 3].maxW) {
        plateaued.push(`${name} (${last.maxW} kg)`);
      }
    }
    if (progressed.length > 0) {
      list.push({ category: 'Güç Artışı', title: 'Ağırlık / Hacim Artışı Yakalandı', message: `Son seanslarda gelişim gösterdiğin hareketler: ${progressed.slice(0, 4).join(', ')}. Harika ilerleme!`, severity: 'Good' });
    }
    if (plateaued.length > 0) {
      list.push({ category: 'Gelişim Önerisi', title: 'Ağırlık Artırma Zamanı', message: `Son 3 seansta aynı kiloda kalan hareketler: ${plateaued.slice(0, 3).join(', ')}. Bir sonraki antrenmanda +2.5 kg veya set başına +1 tekrar dene.`, severity: 'Info' });
    }

    const recentEnergy = (data.Workouts || []).filter((w) => !w.IsRestDay && w.Date >= start7Iso);
    if (recentEnergy.length >= 2) {
      const avgE = recentEnergy.reduce((s, w) => s + (w.EnergyRating || 4), 0) / recentEnergy.length;
      if (avgE <= 2.5) {
        list.push({
          category: 'Toparlanma',
          title: 'Son Antrenmanlarda Enerjin Düşük Görünüyor',
          message: `Son seanslarda ortalama enerji puanın ${round1(avgE)}/5. Uyku süreni (~${p.AverageSleepHours} saat) ve antrenman öncesi karbonhidrat alımını gözden geçir.`,
          severity: 'Warning'
        });
      }
    }

    const weights = [...(data.WeightHistory || [])].sort((a, b) => a.Date.localeCompare(b.Date));
    if (weights.length >= 2) {
      const first = weights.length >= 5 ? weights[weights.length - 5] : weights[0];
      const latest = weights[weights.length - 1];
      const delta = round1(latest.WeightKg - first.WeightKg);
      const sign = delta > 0 ? '+' : '';
      const diffGoal = round1(p.TargetWeightKg - latest.WeightKg);
      list.push({
        category: 'Kilo Trendi',
        title: `Güncel Kilo: ${latest.WeightKg} kg (${sign}${delta} kg)`,
        message: `${first.Date} tarihinden beri değişim ${sign}${delta} kg. Hedef kilon (${p.TargetWeightKg} kg) ile aranda ${Math.abs(diffGoal)} kg var.`,
        severity: 'Info'
      });
    } else {
      let needReminder = weights.length === 0;
      if (!needReminder && weights[0].Date) {
        const diffDays = (new Date(refIso) - new Date(weights[0].Date)) / 86400000;
        needReminder = diffDays >= 7;
      }
      if (needReminder) {
        list.push({
          category: 'Tartı Hatırlatması',
          title: 'Kilo Ölçümü Güncel Değil',
          message: "Spora her gittiğinde Antrenman ekranındaki '⚖️ Bugünkü Kilon' kutusuna tartı sonucunu girersen gidişatını çok daha net analiz edebilirim.",
          severity: 'Info'
        });
      }
    }

    return list;
  }

  function getWeeklyMuscleVolumes(data, refIso) {
    const start7Iso = addDaysIso(refIso, -6);
    const counts = new Map();
    for (const ex of (data.Workouts || []).filter((w) => !w.IsRestDay && w.Date >= start7Iso && w.Date <= refIso).flatMap((w) => w.Exercises || [])) {
      let grp = ex.MuscleGroup || 'Göğüs';
      if (grp.toLowerCase() === 'kol') {
        const nm = (ex.ExerciseName || '').toLowerCase();
        grp = (nm.includes('pushdown') || nm.includes('tricep') || nm.includes('arka')) ? 'Arka Kol' : 'Ön Kol';
      }
      counts.set(grp, (counts.get(grp) || 0) + (Number(ex.Sets) || 0));
    }

    const targets = [
      ['Göğüs', 8, 16],
      ['Sırt', 10, 18],
      ['Omuz', 8, 14],
      ['Arka Kol', 6, 12],
      ['Ön Kol', 6, 12],
      ['Bacak', 8, 16]
    ];

    return targets.map(([group, min, max]) => {
      const sets = counts.get(group) || 0;
      let status, severity;
      if (sets === 0) { status = 'Son 7 günde çalışılmadı'; severity = 'Danger'; }
      else if (sets < min) { status = `Düşük hacim (${min - sets} set daha eklenebilir)`; severity = 'Warning'; }
      else if (sets <= max) { status = 'İdeal hipertrofi aralığında'; severity = 'Good'; }
      else { status = 'Yüksek hacim (toparlanmaya dikkat)'; severity = 'Info'; }
      return { muscleGroup: group, weeklySets: sets, targetMinSets: min, targetMaxSets: max, statusLabel: status, severity };
    });
  }

  function getNextExerciseTargets(data) {
    const map = new Map();
    for (const w of (data.Workouts || []).filter((x) => !x.IsRestDay).sort((a, b) => a.Date.localeCompare(b.Date))) {
      for (const ex of (w.Exercises || [])) {
        if (!ex.ExerciseName || !ex.ExerciseName.trim()) continue;
        const key = ex.ExerciseName.trim().toLocaleLowerCase('tr-TR');
        if (!map.has(key)) map.set(key, []);
        map.get(key).push({ date: w.Date, log: ex });
      }
    }

    const result = [];
    for (const rows of map.values()) {
      const byD = new Map();
      for (const r of rows) {
        if (!byD.has(r.date)) byD.set(r.date, []);
        byD.get(r.date).push(r.log);
      }
      const sessions = [...byD.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([date, logs]) => ({
          date,
          lastLog: logs[logs.length - 1],
          maxWeight: Math.max(...logs.map((x) => x.WeightKg || 0))
        }));

      const latest = sessions[sessions.length - 1];
      const pr = Math.max(...sessions.map((s) => s.maxWeight));
      let trend = 'Başlangıç';
      let nextGoal = '';

      if (sessions.length >= 2) {
        const prev = sessions[sessions.length - 2];
        if (latest.maxWeight > prev.maxWeight) {
          trend = '📈 Yükselişte';
          nextGoal = `${latest.lastLog.Sets}x${latest.lastLog.Reps} @ ${latest.maxWeight} kg koru veya +1 tekrar`;
        } else if (sessions.length >= 3 && latest.maxWeight <= prev.maxWeight && prev.maxWeight <= sessions[sessions.length - 3].maxWeight) {
          trend = '⚡ Artış Zamanı';
          nextGoal = latest.maxWeight > 0
            ? `${latest.lastLog.Sets}x${latest.lastLog.Reps} @ ${latest.maxWeight + 2.5} kg (+2.5 kg) dene`
            : `${latest.lastLog.Sets}x${latest.lastLog.Reps + 2} tekrar hedefle`;
        } else {
          trend = '➡️ Sabit';
          nextGoal = latest.maxWeight > 0
            ? `${latest.lastLog.Sets}x${latest.lastLog.Reps + 1} tekrar veya +2.5 kg`
            : `${latest.lastLog.Sets}x${latest.lastLog.Reps + 1} tekrar`;
        }
      } else {
        nextGoal = latest.maxWeight > 0
          ? `${latest.lastLog.Sets}x${latest.lastLog.Reps + 1} @ ${latest.maxWeight} kg dene`
          : `${latest.lastLog.Sets}x${latest.lastLog.Reps + 1} tekrar dene`;
      }

      result.push({
        exerciseName: latest.lastLog.ExerciseName.trim(),
        muscleGroup: latest.lastLog.MuscleGroup,
        lastPerformance: `${latest.date}: ${latest.lastLog.Sets}x${latest.lastLog.Reps} @ ${latest.lastLog.WeightKg} kg`,
        nextGoalText: nextGoal,
        prWeightKg: pr,
        trendTag: trend
      });
    }

    return result.sort((a, b) => b.lastPerformance.localeCompare(a.lastPerformance)).slice(0, 12);
  }

  function evaluateMealFeedback(calories, proteinG, carbG, fatG, todayBefore, profile) {
    if (calories <= 0) return '';
    const protPct = profile.DailyProteinGoal > 0 ? Math.round((proteinG / profile.DailyProteinGoal) * 100) : 0;
    const protPer100 = (proteinG / calories) * 100.0;
    const afterCal = todayBefore.calories + calories;
    const remCalAfter = profile.DailyCalorieGoal - afterCal;

    const notes = [];
    if (protPer100 >= 9.0) notes.push(`💪 Harika protein yoğunluğu! Günlük protein hedefinin %${protPct}'ını karşılıyor.`);
    else if (protPer100 >= 5.5) notes.push(`👍 Dengeli öğün — günlük protein hedefinin %${protPct}'ı.`);
    else notes.push('ℹ️ Karbonhidrat/yağ ağırlıklı öğün (günün devamında tavuk/lor/ton ile dengeleyebilirsin).');

    if (fatG >= 25 && (todayBefore.fatG + fatG) > profile.DailyFatGoal) {
      notes.push(`⚠️ Bu öğünle günlük yağ hedefini (${profile.DailyFatGoal}g) aşacaksın.`);
    }
    notes.push(remCalAfter >= 0
      ? `Eklenince kalan bütçe: ${remCalAfter} kcal.`
      : `Eklenince günlük kalori hedefini ${Math.abs(remCalAfter)} kcal aşar.`);
    return notes.join(' ');
  }

  function exportCoachReport(data, days = 14) {
    const todayIso = toIsoDate(new Date());
    const startIso = addDaysIso(todayIso, -(days - 1));
    const recentWorkouts = (data.Workouts || []).filter((w) => w.Date >= startIso).sort((a, b) => b.Date.localeCompare(a.Date));
    const recentMeals = (data.Meals || []).filter((m) => m.Date >= startIso);

    const byDate = new Map();
    for (const m of recentMeals) {
      if (!byDate.has(m.Date)) byDate.set(m.Date, { date: m.Date, cal: 0, prot: 0, carb: 0, fat: 0 });
      const d = byDate.get(m.Date);
      d.cal += m.Calories || 0;
      d.prot += m.ProteinG || 0;
      d.carb += m.CarbG || 0;
      d.fat += m.FatG || 0;
    }
    const mealDays = [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date));
    const avg = (arr, key) => arr.length ? arr.reduce((s, x) => s + x[key], 0) / arr.length : 0;

    const prs = getPersonalRecords(data).slice(0, 10);
    const feedbacks = generateCoachFeedback(data, todayIso);
    const weeklyCount = getWeeklyWorkoutCount(data, todayIso);
    const streak = getActiveStreakDays(data, todayIso);
    const p = data.Profile;

    const lines = [
      `# GymTakip İlerleme Raporu (${formatTurkishDate(todayIso)})`,
      '',
      '## Profil & Hedefler',
      `- **Sporcu:** ${p.Name} (${p.Gender}, ${p.Age} yaş, ${p.HeightCm} cm)`,
      `- **Kilo:** ${p.CurrentWeightKg} kg → Hedef: ${p.TargetWeightKg} kg`,
      `- **Ana Hedef:** ${p.GoalType} | **Aktivite:** ${p.ActivityLevel} | **Seviye:** ${p.ExperienceLevel} | **Yer:** ${p.TrainingLocation}`,
      `- **Ortalama Uyku:** ${p.AverageSleepHours} saat | **Günlük Hedefler:** ${p.DailyCalorieGoal} kcal | P: ${p.DailyProteinGoal}g | K: ${p.DailyCarbGoal}g | Y: ${p.DailyFatGoal}g | Su: ${p.DailyWaterGoalMl} ml`,
      `- **Haftalık Antrenman:** Bu hafta ${weeklyCount} / ${p.WeeklyWorkoutGoal} gün | **Aktif Seri:** ${streak} gün`
    ];
    if (p.LifeStory) lines.push(`- **Hayat Düzeni:** ${p.LifeStory}`);
    if (p.FoodPreferences) lines.push(`- **Beslenme Tercihleri:** ${p.FoodPreferences}`);
    if (p.Limitations) lines.push(`- **Kısıtlar / Hassasiyetler:** ${p.Limitations}`);
    if (p.CustomPlanSummary) {
      lines.push('', '### Kişisel Program Özeti', p.CustomPlanSummary);
    }

    lines.push(
      '',
      `## Son ${days} Gün Beslenme Özeti (${mealDays.length} kayıtlı gün)`,
      `- **Ortalama:** ${Math.round(avg(mealDays, 'cal'))} kcal | Protein: ${round1(avg(mealDays, 'prot'))}g | Karb: ${round1(avg(mealDays, 'carb'))}g | Yağ: ${round1(avg(mealDays, 'fat'))}g`
    );
    for (const d of mealDays.slice(0, 7)) {
      lines.push(`  - \`${d.date}\`: ${d.cal} kcal (P: ${round1(d.prot)}g, K: ${round1(d.carb)}g, Y: ${round1(d.fat)}g)`);
    }

    const sportCount = recentWorkouts.filter((w) => !w.IsRestDay).length;
    const offCount = recentWorkouts.filter((w) => w.IsRestDay).length;
    lines.push('', `## Son ${days} Gün Antrenmanlar (${sportCount} spor, ${offCount} OFF)`);
    if (recentWorkouts.length === 0) {
      lines.push('- Henüz antrenman kaydı yok.');
    } else {
      for (const w of recentWorkouts) {
        if (w.IsRestDay) {
          lines.push(`- **${w.Date} — ☕ OFF (Dinlenme Günü)**${w.Notes ? ` (${w.Notes})` : ''}`);
          continue;
        }
        lines.push(`- **${w.Date} — ${w.Title}** (${w.DurationMinutes} dk, Enerji ${w.EnergyRating}/5, Toplam Hacim: ${calcSessionVolume(w)} kg)`);
        for (const ex of (w.Exercises || [])) {
          lines.push(`  - ${ex.ExerciseName} [${ex.MuscleGroup}]: ${ex.Sets}x${ex.Reps} @ ${ex.WeightKg} kg (Hacim: ${calcExerciseVolume(ex)} kg)`);
        }
      }
    }

    if (prs.length > 0) {
      lines.push('', '## Kişisel Rekorlar (PR)');
      for (const pr of prs) {
        lines.push(`- **${pr.exerciseName}** (${pr.muscleGroup}): Max ${pr.maxWeightKg} kg | Tahmini 1RM: ${pr.best1RM} kg | Son: ${pr.lastDate}`);
      }
    }

    if ((data.WeightHistory || []).length > 0) {
      lines.push('', '## Son Kilo Ölçümleri');
      for (const w of [...data.WeightHistory].sort((a, b) => b.Date.localeCompare(a.Date)).slice(0, 7)) {
        lines.push(`- \`${w.Date}\`: ${w.WeightKg} kg${w.Note ? ` (${w.Note})` : ''}`);
      }
    }

    lines.push('', '## Otomatik İlerleme Notları');
    for (const fb of feedbacks) {
      lines.push(`- **[${fb.category}] ${fb.title}:** ${fb.message}`);
    }

    return lines.join('\n');
  }

  return {
    clamp,
    round1,
    toIsoDate,
    addDaysIso,
    formatTurkishDate,
    formatMonthYear,
    newId,
    foldTurkish,
    convertUnitToGrams,
    toFoodPresets,
    parseTurkishMeal,
    calcExerciseVolume,
    calcEstimated1RM,
    calcSessionVolume,
    calcSessionSets,
    getDailySummary,
    getWeekBounds,
    getWeeklyWorkoutCount,
    getWeeklyRestDayCount,
    getActiveStreakDays,
    getPersonalRecords,
    getLastExercisePerformance,
    createTemplateExercisesWithLastWeights,
    calculateRecommendedMacros,
    buildCustomPlanSummary,
    calculateDailyScore,
    generateCoachFeedback,
    getWeeklyMuscleVolumes,
    getNextExerciseTargets,
    evaluateMealFeedback,
    exportCoachReport
  };
})();
