// GymTakip v6.1 — Set-Set Antrenman, Türkçe Besin Çözümleyici & Gözlem/Analiz Motoru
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

  // ==================== SET-BY-SET HELPERS (N / W / D / F) ====================
  function ensureSetEntries(ex) {
    if (Array.isArray(ex.SetEntries) && ex.SetEntries.length > 0) {
      for (const s of ex.SetEntries) {
        if (!s.type) s.type = 'N';
      }
      return ex.SetEntries;
    }
    const count = Math.max(1, Number(ex.Sets) || 1);
    const reps = Math.max(1, Number(ex.Reps) || 10);
    const weight = round1(Number(ex.WeightKg) || 0);
    ex.SetEntries = Array.from({ length: count }, () => ({ weightKg: weight, reps, type: 'N' }));
    return ex.SetEntries;
  }

  function getWorkingSets(ex) {
    const all = ensureSetEntries({ ...ex });
    const work = all.filter((s) => (s.type || 'N') !== 'W');
    return work.length > 0 ? work : all;
  }

  function syncExerciseFromSets(ex) {
    const list = ensureSetEntries(ex);
    const work = getWorkingSets(ex);
    ex.Sets = work.length;
    const maxW = work.reduce((m, s) => Math.max(m, Number(s.weightKg) || 0), 0);
    const topSet = work.find((s) => (Number(s.weightKg) || 0) === maxW) || work[0] || list[0];
    ex.WeightKg = round1(maxW);
    ex.Reps = Math.max(1, Number(topSet.reps) || 1);
    return ex;
  }

  function getExerciseMaxWeight(ex) {
    if (Array.isArray(ex.SetEntries) && ex.SetEntries.length > 0) {
      const work = getWorkingSets(ex);
      return round1(work.reduce((m, s) => Math.max(m, Number(s.weightKg) || 0), 0));
    }
    return round1(Number(ex.WeightKg) || 0);
  }

  function getExerciseSetCount(ex) {
    if (Array.isArray(ex.SetEntries) && ex.SetEntries.length > 0) return getWorkingSets(ex).length;
    return Number(ex.Sets) || 0;
  }

  function calcExerciseVolume(ex) {
    if (Array.isArray(ex.SetEntries) && ex.SetEntries.length > 0) {
      return round1(getWorkingSets(ex).reduce((sum, s) => sum + ((Number(s.weightKg) || 0) * (Number(s.reps) || 0)), 0));
    }
    return round1((Number(ex.Sets) || 0) * (Number(ex.Reps) || 0) * (Number(ex.WeightKg) || 0));
  }

  function calcEstimated1RM(ex) {
    if (Array.isArray(ex.SetEntries) && ex.SetEntries.length > 0) {
      return round1(getWorkingSets(ex).reduce((best, s) => {
        const w = Number(s.weightKg) || 0;
        const r = Number(s.reps) || 0;
        const est = w > 0 ? w * (1.0 + r / 30.0) : 0;
        return Math.max(best, est);
      }, 0));
    }
    const w = Number(ex.WeightKg) || 0;
    const r = Number(ex.Reps) || 0;
    return w > 0 ? round1(w * (1.0 + r / 30.0)) : 0;
  }

  function formatExerciseSetsSummary(ex) {
    if (Array.isArray(ex.SetEntries) && ex.SetEntries.length > 0) {
      const work = getWorkingSets(ex);
      const first = work[0];
      const allSame = work.every((s) =>
        round1(s.weightKg) === round1(first.weightKg) && Number(s.reps) === Number(first.reps));
      if (allSame) {
        return `${work.length}x${first.reps} @ ${round1(first.weightKg)} kg`;
      }
      return work.map((s) => `${s.type && s.type !== 'N' ? `[${s.type}] ` : ''}${round1(s.weightKg)}kg×${s.reps}`).join(', ');
    }
    return `${ex.Sets}x${ex.Reps} @ ${round1(ex.WeightKg)} kg`;
  }

  function calcSessionVolume(w) {
    return round1((w.Exercises || []).reduce((s, e) => s + calcExerciseVolume(e), 0));
  }

  function calcSessionSets(w) {
    return (w.Exercises || []).reduce((s, e) => s + getExerciseSetCount(e), 0);
  }

  // ==================== FOOD DB & PARSER ====================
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
    s = s.replace(/(?<![\p{L}\d])bir(?=\s+(?:yemek|tatlı|tatli|çay|cay|su|adet|dilim|ölçek|olcek|porsiyon|kase|kutu|avuç|avuc|fincan|kupa|şişe|sise|paket|muz|yumurta|elma|lahmacun|simit|tost|döner|doner|tantuni|mocha|latte|kahve|bar|waspco|cappuccino|americano|soda|kola|gofret|cips|börek|borek|poğaça|pogaca|açma|acma|kruvasan|waffle|pankek|baklava|dondurma|kumpir|pilav|makarna|tavuk|corba|çorba))/gu, '1');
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
    // Split on separators and Turkish conjunctions ('ve', 'ile', 'artı') before numeric chunks
    const rawChunks = normalized.split(/[\r\n+;,]+/).filter((x) => x.trim());
    const primaryChunks = [];
    for (const rc of rawChunks) {
      for (const sub of rc.split(/\s+(?:ve|ile|artı|arti)\s+/i)) {
        if (sub && sub.trim()) primaryChunks.push(sub.trim());
      }
    }

    const segments = [];
    for (const chunk of primaryChunks) {
      const split = chunk.split(/(?<![\p{L}\d.,])(?=\d+(?:[.,]\d+)?(?:\s|[\p{L}]))/gu);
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
    const day = dt.getDay();
    const diff = day === 0 ? 6 : day - 1;
    const monday = new Date(dt);
    monday.setDate(dt.getDate() - diff);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return { startIso: toIsoDate(monday), endIso: toIsoDate(sunday), monday };
  }

  function getWeeklyWorkoutCount(data, refIso) {
    const { startIso, endIso } = getWeekBounds(refIso);
    return new Set(
      (data.Workouts || [])
        .filter((w) => !w.IsRestDay && w.Date >= startIso && w.Date <= endIso)
        .map((w) => w.Date)
    ).size;
  }

  function getWeeklyRestDayCount(data, refIso) {
    const { startIso, endIso } = getWeekBounds(refIso);
    return new Set(
      (data.Workouts || [])
        .filter((w) => w.IsRestDay && w.Date >= startIso && w.Date <= endIso)
        .map((w) => w.Date)
    ).size;
  }

  function getActiveStreakDays(data, refIso) {
    const activeDates = new Set([
      ...(data.Workouts || []).map((w) => w.Date),
      ...(data.Meals || []).map((m) => m.Date)
    ]);
    if (activeDates.size === 0) return 0;

    const paused = Boolean(data.Profile && data.Profile.PauseMode && data.Profile.PauseMode !== 'none');
    let cursor = refIso;
    if (!activeDates.has(cursor)) {
      if (paused) {
        const sorted = [...activeDates].filter((d) => d <= refIso).sort();
        if (sorted.length === 0) return 0;
        cursor = sorted[sorted.length - 1];
      } else {
        cursor = addDaysIso(cursor, -1);
      }
    }
    let streak = 0;
    while (activeDates.has(cursor)) {
      streak++;
      cursor = addDaysIso(cursor, -1);
    }
    return streak;
  }

  function getRecent7DayNutritionStats(data, refIso) {
    const start7Iso = addDaysIso(refIso, -6);
    const byDate = new Map();
    for (const m of (data.Meals || []).filter((x) => x.Date >= start7Iso && x.Date <= refIso)) {
      if (!byDate.has(m.Date)) byDate.set(m.Date, { cal: 0, prot: 0, carb: 0, fat: 0 });
      const row = byDate.get(m.Date);
      row.cal += m.Calories || 0;
      row.prot += m.ProteinG || 0;
      row.carb += m.CarbG || 0;
      row.fat += m.FatG || 0;
    }
    const days = [...byDate.values()];
    if (days.length === 0) return { loggedDays: 0, avgCal: 0, avgProt: 0, avgCarb: 0, avgFat: 0 };
    return {
      loggedDays: days.length,
      avgCal: Math.round(days.reduce((s, d) => s + d.cal, 0) / days.length),
      avgProt: round1(days.reduce((s, d) => s + d.prot, 0) / days.length),
      avgCarb: round1(days.reduce((s, d) => s + d.carb, 0) / days.length),
      avgFat: round1(days.reduce((s, d) => s + d.fat, 0) / days.length)
    };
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
      const bestWeight = Math.max(...entries.map((x) => getExerciseMaxWeight(x.ex)));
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
      prWeight: Math.max(...matches.map((m) => getExerciseMaxWeight(m.log)))
    };
  }

  function createTemplateExercisesWithLastWeights(data, splitKey) {
    const tpl = (window.WORKOUT_SPLIT_TEMPLATES || {})[splitKey] || [];
    return tpl.map((item) => {
      const { lastLog, lastDate } = getLastExercisePerformance(data, item.exerciseName);
      let setEntries;
      if (lastLog && Array.isArray(lastLog.SetEntries) && lastLog.SetEntries.length > 0) {
        setEntries = lastLog.SetEntries.map((s) => ({
          weightKg: round1(Number(s.weightKg) || 0),
          reps: Math.max(1, Number(s.reps) || item.defaultReps),
          type: s.type || 'N'
        }));
      } else {
        const count = lastLog && lastLog.Sets > 0 ? lastLog.Sets : item.defaultSets;
        const reps = lastLog && lastLog.Reps > 0 ? lastLog.Reps : item.defaultReps;
        const wKg = lastLog ? getExerciseMaxWeight(lastLog) : 0;
        setEntries = Array.from({ length: count }, () => ({ weightKg: wKg, reps, type: 'N' }));
      }

      const ex = {
        Id: newId(),
        ExerciseName: item.exerciseName,
        MuscleGroup: item.muscleGroup,
        Sets: setEntries.length,
        Reps: setEntries[0].reps,
        WeightKg: setEntries[0].weightKg,
        SetEntries: setEntries,
        EffortFeel: '',
        LastSummary: lastLog ? `${lastDate}: ${formatExerciseSetsSummary(lastLog)}` : ''
      };
      return syncExerciseFromSets(ex);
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
      `🎯 ${p.Name} İçin Kişisel Program`,
      p.GoalsEnabled
        ? `• Günlük Hedef: ${p.DailyCalorieGoal} kcal | P: ${p.DailyProteinGoal}g | K: ${p.DailyCarbGoal}g | Y: ${p.DailyFatGoal}g | Su: ${p.DailyWaterGoalMl} ml`
        : '• Mod: Gözlem & Kayıt (1-2 hafta sonra rapora göre hedef belirlenecek)',
      '',
      '🏋️ İtiş / Çekiş / Üst Vücut Düzeni:',
      '• İtiş: Chest Press, Pec Deck Fly, Shoulder Press, Lateral Raise, Halatlı Arka Kol',
      '• Çekiş: Lat Pulldown, Seated Cable Row, Halatlı Sırt, Ters Pec Deck Fly, Hammer Curl, Dumbbell Curl',
      '• Üst Vücut: İtiş + Çekiş birleşimi | Dinlenme: ☕ OFF'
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
    return { totalScore: total, grade, calorieScore: calScore, proteinScore: protScore, waterScore, workoutScore };
  }

  function generateCoachFeedback(data, refIso) {
    const list = [];
    const summaryToday = getDailySummary(data, refIso);
    const p = data.Profile;
    const goalsOn = Boolean(p.GoalsEnabled);

    if ((data.Workouts || []).length === 0 && (data.Meals || []).length === 0) {
      list.push({
        category: 'Gözlem Başlangıcı',
        title: 'Yediklerini & Antrenmanlarını Kaydet',
        message: '1–2 hafta boyunca rutin yemeklerini ve sette yaptığın ağırlıkları gir. Sonra Profil ekranından Rapor Kopyala deyip Antigravity\'ye at, gerçek verine göre sana özel hedefler çıkaralım.',
        severity: 'Info'
      });
      return list;
    }

    if (goalsOn) {
      const remCal = p.DailyCalorieGoal - summaryToday.calories;
      const remProt = round1(p.DailyProteinGoal - summaryToday.proteinG);
      if (summaryToday.calories === 0) {
        list.push({ category: 'Bugünkü Beslenme', title: 'Henüz Öğün Girilmedi', message: `Hedefin ${p.DailyCalorieGoal} kcal ve ${p.DailyProteinGoal}g protein.`, severity: 'Info' });
      } else if (remProt > 15) {
        list.push({ category: 'Protein Takibi', title: `Protein Hedefine ${remProt} g Kaldı`, message: `Bugün ${summaryToday.proteinG}/${p.DailyProteinGoal}g protein ve ${summaryToday.calories} kcal aldın (Kalan: ${remCal} kcal).`, severity: remCal < 150 ? 'Warning' : 'Info' });
      } else {
        list.push({ category: 'Protein Takibi', title: 'Günlük Protein Hedefi Tamam!', message: `${summaryToday.proteinG}g protein alındı. Kalan kalori bütçen: ${remCal} kcal.`, severity: 'Good' });
      }
    } else {
      if (summaryToday.calories === 0) {
        list.push({ category: 'Bugünkü Beslenme', title: 'Bugün Henüz Öğün Girilmedi', message: 'Beslenme sekmesinden rutin tuşlarına dokunarak veya ekstra yemeğini yazarak makrolarını toplayabilirsin.', severity: 'Info' });
      } else {
        const protPctCal = summaryToday.calories > 0 ? Math.round((summaryToday.proteinG * 4 / summaryToday.calories) * 100) : 0;
        list.push({
          category: 'Bugünkü Makro Özeti',
          title: `${summaryToday.calories} kcal • ${summaryToday.proteinG}g Protein`,
          message: `Bugünkü dağılım: Protein ${summaryToday.proteinG}g (%${protPctCal} kalori payı) • Karb ${summaryToday.carbG}g • Yağ ${summaryToday.fatG}g${summaryToday.waterMl > 0 ? ` • Su ${summaryToday.waterMl} ml` : ''}.`,
          severity: protPctCal >= 25 ? 'Good' : 'Info'
        });
      }
    }

    const stats7 = getRecent7DayNutritionStats(data, refIso);
    if (stats7.loggedDays >= 2) {
      list.push({
        category: '7 Günlük Ortalama',
        title: `${stats7.loggedDays} Günlük Ortalaman: ${stats7.avgCal} kcal • ${stats7.avgProt}g P`,
        message: `Son ${stats7.loggedDays} günde ortalama ${stats7.avgCal} kcal | P: ${stats7.avgProt}g • K: ${stats7.avgCarb}g • Y: ${stats7.avgFat}g tüketmişsin.`,
        severity: 'Info'
      });
    }

    const weeklyWorkouts = getWeeklyWorkoutCount(data, refIso);
    const weeklyOffs = getWeeklyRestDayCount(data, refIso);
    list.push({
      category: 'Haftalık Spor',
      title: `Bu Hafta ${weeklyWorkouts} Antrenman • ${weeklyOffs} OFF`,
      message: weeklyWorkouts > 0
        ? `Bu hafta ${weeklyWorkouts} gün salona gidip ${weeklyOffs} dinlenme günü girdin.`
        : 'Bu hafta henüz antrenman kaydı yok; Antrenman sekmesinden tek tıkla gününü başlatabilirsin.',
      severity: weeklyWorkouts >= 3 ? 'Good' : 'Info'
    });

    const start14Iso = addDaysIso(refIso, -13);
    const recentExercises = (data.Workouts || [])
      .filter((w) => !w.IsRestDay && w.Date >= start14Iso)
      .flatMap((w) => w.Exercises || []);

    if (recentExercises.length >= 4) {
      const pushSets = recentExercises
        .filter((e) => ['Göğüs', 'Omuz', 'Arka Kol'].includes(e.MuscleGroup))
        .reduce((s, e) => s + getExerciseSetCount(e), 0);
      const pullSets = recentExercises
        .filter((e) => ['Sırt', 'Ön Kol'].includes(e.MuscleGroup))
        .reduce((s, e) => s + getExerciseSetCount(e), 0);

      if (pushSets > 0 && pullSets === 0) {
        list.push({ category: 'İtiş / Çekiş Dengesi', title: `Son 14 Günde ${pushSets} İtiş Seti (Çekiş Yok)`, message: "Sırt ve omuz dengesi için sonraki antrenmanda '💪 Çekiş Günü' ekleyebilirsin.", severity: 'Warning' });
      } else if (pullSets > 0 && pushSets === 0) {
        list.push({ category: 'İtiş / Çekiş Dengesi', title: `Son 14 Günde ${pullSets} Çekiş Seti (İtiş Yok)`, message: "Denge için sonraki seansta '🔥 İtiş Günü' ekleyebilirsin.", severity: 'Info' });
      } else if (pushSets > 0 && pullSets > 0) {
        const balanced = pushSets <= pullSets * 1.45 && pullSets <= pushSets * 1.45;
        list.push({
          category: 'İtiş / Çekiş Dengesi',
          title: balanced ? `İtiş ve Çekiş Dengeli (${pushSets} vs ${pullSets} set)` : `İtiş: ${pushSets} set • Çekiş: ${pullSets} set`,
          message: balanced ? 'Göğüs/omuz/arka kol ve sırt/ön kol hacmin son 2 haftada dengeli ilerliyor.' : 'Bir tarafın set hacmi diğerine göre önde gidiyor; sıradaki seanslarda dengeleyebilirsin.',
          severity: balanced ? 'Good' : 'Info'
        });
      }
    }

    const exMap = new Map();
    for (const w of (data.Workouts || []).filter((x) => !x.IsRestDay).sort((a, b) => a.Date.localeCompare(b.Date))) {
      for (const ex of (w.Exercises || [])) {
        if (!ex.ExerciseName || getExerciseMaxWeight(ex) <= 0) continue;
        const key = ex.ExerciseName.trim().toLocaleLowerCase('tr-TR');
        if (!exMap.has(key)) exMap.set(key, []);
        exMap.get(key).push({ date: w.Date, ex });
      }
    }
    const progressed = [];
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
          maxW: Math.max(...listEx.map((x) => getExerciseMaxWeight(x))),
          vol: listEx.reduce((s, x) => s + calcExerciseVolume(x), 0)
        }));
      if (sessions.length < 2) continue;
      const prev = sessions[sessions.length - 2];
      const last = sessions[sessions.length - 1];
      if (last.maxW > prev.maxW || last.vol > prev.vol * 1.03) {
        progressed.push(`${rows[0].ex.ExerciseName} (${prev.maxW}→${last.maxW} kg)`);
      }
    }
    if (progressed.length > 0) {
      list.push({ category: 'Güç Artışı', title: 'Ağırlık / Hacim Artışı Yakalandı', message: `Gelişim gösterdiğin hareketler: ${progressed.slice(0, 4).join(', ')}.`, severity: 'Good' });
    }

    const weights = [...(data.WeightHistory || [])].sort((a, b) => a.Date.localeCompare(b.Date));
    if (weights.length >= 2) {
      const first = weights.length >= 5 ? weights[weights.length - 5] : weights[0];
      const latest = weights[weights.length - 1];
      const delta = round1(latest.WeightKg - first.WeightKg);
      const sign = delta > 0 ? '+' : '';
      list.push({
        category: 'Kilo Trendi',
        title: `Güncel Kilo: ${latest.WeightKg} kg (${sign}${delta} kg)`,
        message: `${first.Date} tarihinden beri değişim ${sign}${delta} kg.`,
        severity: 'Info'
      });
    } else if (weights.length === 1) {
      list.push({ category: 'Kilo Kaydı', title: `Son Tartı: ${weights[0].WeightKg} kg (${weights[0].Date})`, message: 'Spora gittiğin günlerde tartı girdikçe kilo trendin otomatik çıkacak.', severity: 'Info' });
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
      counts.set(grp, (counts.get(grp) || 0) + getExerciseSetCount(ex));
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
      if (sets === 0) { status = 'Henüz çalışılmadı'; severity = 'Danger'; }
      else if (sets < min) { status = `${sets} set`; severity = 'Warning'; }
      else if (sets <= max) { status = `${sets} set (İdeal)`; severity = 'Good'; }
      else { status = `${sets} set (Yüksek)`; severity = 'Info'; }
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
          maxWeight: Math.max(...logs.map((x) => getExerciseMaxWeight(x)))
        }));

      const latest = sessions[sessions.length - 1];
      const pr = Math.max(...sessions.map((s) => s.maxWeight));
      let trend = 'Başlangıç';
      let nextGoal = latest.maxWeight > 0 ? `${latest.maxWeight} kg ile +1 tekrar veya +2.5 kg hedefle` : 'Tekrar sayını +1 artır';

      if (sessions.length >= 2) {
        const prev = sessions[sessions.length - 2];
        if (latest.maxWeight > prev.maxWeight) {
          trend = '📈 Yükselişte';
          nextGoal = `${latest.maxWeight} kg koru veya setlere +1 tekrar ekle`;
        } else if (sessions.length >= 3 && latest.maxWeight <= prev.maxWeight && prev.maxWeight <= sessions[sessions.length - 3].maxWeight) {
          trend = '⚡ Artış Zamanı';
          nextGoal = latest.maxWeight > 0 ? `İlk seti ${latest.maxWeight + 2.5} kg (+2.5 kg) dene` : 'Setlere +2 tekrar ekle';
        } else {
          trend = '➡️ Sabit';
        }
      }

      result.push({
        exerciseName: latest.lastLog.ExerciseName.trim(),
        muscleGroup: latest.lastLog.MuscleGroup,
        lastPerformance: `${latest.date}: ${formatExerciseSetsSummary(latest.lastLog)}`,
        nextGoalText: nextGoal,
        prWeightKg: pr,
        trendTag: trend
      });
    }

    return result.sort((a, b) => b.lastPerformance.localeCompare(a.lastPerformance)).slice(0, 12);
  }

  function evaluateMealFeedback(calories, proteinG, carbG, fatG, todayBefore, profile) {
    if (calories <= 0) return '';
    const protPer100 = (proteinG / calories) * 100.0;
    const afterCal = todayBefore.calories + calories;
    const afterProt = round1(todayBefore.proteinG + proteinG);

    const notes = [];
    if (protPer100 >= 9.0) notes.push('💪 Yüksek protein yoğunluğu.');
    else if (protPer100 >= 5.5) notes.push('👍 Dengeli öğün.');
    else notes.push('ℹ️ Karbonhidrat/yağ ağırlıklı öğün.');

    if (profile.GoalsEnabled) {
      const remCal = profile.DailyCalorieGoal - afterCal;
      notes.push(remCal >= 0 ? `Kalan bütçe: ${remCal} kcal.` : `Hedefi ${Math.abs(remCal)} kcal aşar.`);
    } else {
      notes.push(`Eklenince gün toplamı: ${afterCal} kcal • ${afterProt}g Protein.`);
    }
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
    const pauseNote = p.PauseMode && p.PauseMode !== 'none' ? ` | 🛡️ Mola Modu: ${p.PauseMode}` : '';

    const lines = [
      `# GymTakip İlerleme Raporu (${formatTurkishDate(todayIso)})`,
      '',
      '## Profil',
      `- **Sporcu:** ${p.Name} (${p.Age} yaş, ${p.HeightCm} cm)`,
      `- **Kilo:** ${p.CurrentWeightKg} kg → Hedef: ${p.TargetWeightKg} kg${pauseNote}`,
      p.GoalsEnabled
        ? `- **Günlük Hedefler:** ${p.DailyCalorieGoal} kcal | P: ${p.DailyProteinGoal}g | K: ${p.DailyCarbGoal}g | Y: ${p.DailyFatGoal}g | Su: ${p.DailyWaterGoalMl} ml`
        : '- **Takip Modu:** Gözlem (Henüz sabit makro hedefi konmadı)',
      `- **Bu Hafta Antrenman:** ${weeklyCount} gün | **Aktif Seri:** ${streak} gün`,
      '',
      `## Son ${days} Gün Beslenme Özeti (${mealDays.length} kayıtlı gün)`,
      `- **Ortalama:** ${Math.round(avg(mealDays, 'cal'))} kcal | Protein: ${round1(avg(mealDays, 'prot'))}g | Karb: ${round1(avg(mealDays, 'carb'))}g | Yağ: ${round1(avg(mealDays, 'fat'))}g`
    ];
    for (const d of mealDays.slice(0, 14)) {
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
          lines.push(`  - ${ex.ExerciseName} [${ex.MuscleGroup}]: ${formatExerciseSetsSummary(ex)} (Hacim: ${calcExerciseVolume(ex)} kg)`);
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
      for (const w of [...data.WeightHistory].sort((a, b) => b.Date.localeCompare(a.Date)).slice(0, 10)) {
        lines.push(`- \`${w.Date}\`: ${w.WeightKg} kg${w.Note ? ` (${w.Note})` : ''}`);
      }
    }

    lines.push('', '## Otomatik Gözlem Notları');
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
    ensureSetEntries,
    getWorkingSets,
    syncExerciseFromSets,
    getExerciseMaxWeight,
    getExerciseSetCount,
    calcExerciseVolume,
    calcEstimated1RM,
    formatExerciseSetsSummary,
    calcSessionVolume,
    calcSessionSets,
    convertUnitToGrams,
    toFoodPresets,
    parseTurkishMeal,
    getDailySummary,
    getWeekBounds,
    getWeeklyWorkoutCount,
    getWeeklyRestDayCount,
    getActiveStreakDays,
    getRecent7DayNutritionStats,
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
