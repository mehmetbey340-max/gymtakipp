// GymTakip v7.0 — Bilim, Toparlanma, Metabolizma, Bütçe & Deney Motoru
window.GymScience = (() => {
  const E = window.GymEngine;

  const DEFAULT_FOOD_PRICES = [
    { key: 'tavuk', label: 'Tavuk Göğsü (1 kg)', keywords: ['tavuk', 'göğüs', 'gogus'], unitLabel: '1 kg (~1650 kcal, 310g P)', priceTl: 220, proteinPerPackG: 310 },
    { key: 'yumurta', label: 'Yumurta (15\'li Koli)', keywords: ['yumurta'], unitLabel: '15 adet (~105g P)', priceTl: 95, proteinPerPackG: 105 },
    { key: 'whey', label: 'Proteinocean Whey (400g / 16 Ölçek)', keywords: ['whey', 'proteinocean'], unitLabel: '16 ölçek (~304g P)', priceTl: 650, proteinPerPackG: 304 },
    { key: 'lor', label: 'Lor Peyniri (500g)', keywords: ['lor'], unitLabel: '500g (~85g P)', priceTl: 65, proteinPerPackG: 85 },
    { key: 'waspco', label: 'Waspco Protein Bar (1 Adet)', keywords: ['waspco', 'protein bar'], unitLabel: '1 adet (15g P)', priceTl: 45, proteinPerPackG: 15 },
    { key: 'yogurt', label: 'Yoğurt (1 kg)', keywords: ['yoğurt', 'yogurt'], unitLabel: '1 kg (~45g P)', priceTl: 65, proteinPerPackG: 45 },
    { key: 'yulaf', label: 'Yulaf Ezmesi (500g)', keywords: ['yulaf'], unitLabel: '500g (~65g P)', priceTl: 55, proteinPerPackG: 65 },
    { key: 'tantuni', label: 'Okul Tantuni + Pilav (1 Porsiyon)', keywords: ['tantuni'], unitLabel: '1 porsiyon (~29.4g P)', priceTl: 160, proteinPerPackG: 29.4 },
    { key: 'kahve', label: 'Dışarı Kahve / Mocha (1 Bardak)', keywords: ['mocha', 'latte', 'macchiato', 'cappuccino', 'americano'], unitLabel: '1 bardak (~6g P)', priceTl: 120, proteinPerPackG: 6 }
  ];

  // #1 + #31 Akıllı Dinlenme Süresi (Bileşik: 120sn, İzole: 75sn)
  function getSmartRestSeconds(exerciseName, muscleGroup) {
    const nm = (exerciseName || '').toLowerCase();
    const isIsolation = nm.includes('fly') || nm.includes('lateral') || nm.includes('curl') ||
      nm.includes('pushdown') || nm.includes('extension') || nm.includes('face pull') ||
      nm.includes('pullover') || nm.includes('plank') || muscleGroup === 'Ön Kol' || muscleGroup === 'Arka Kol';
    return isIsolation ? 75 : 120;
  }

  // #4 Canlı Kas Toparlanma Haritası (6 kas grubu)
  function getMuscleRecoveryMap(data, refIso) {
    const groups = ['Göğüs', 'Sırt', 'Omuz', 'Arka Kol', 'Ön Kol', 'Bacak'];
    const refTime = new Date(refIso + 'T18:00:00').getTime();

    return groups.map((grp) => {
      let lastDate = null;
      let lastHard = false;
      let lastSets = 0;

      const sorted = (data.Workouts || [])
        .filter((w) => !w.IsRestDay && w.Date <= refIso)
        .sort((a, b) => b.Date.localeCompare(a.Date));

      for (const w of sorted) {
        const matching = (w.Exercises || []).filter((ex) => {
          let g = ex.MuscleGroup || '';
          if (g.toLowerCase() === 'kol') {
            const nm = (ex.ExerciseName || '').toLowerCase();
            g = (nm.includes('pushdown') || nm.includes('tricep') || nm.includes('arka')) ? 'Arka Kol' : 'Ön Kol';
          }
          return g === grp;
        });
        if (matching.length > 0) {
          lastDate = w.Date;
          lastSets = matching.reduce((s, ex) => s + E.getExerciseSetCount(ex), 0);
          lastHard = matching.some((ex) => ex.EffortFeel === 'failure');
          break;
        }
      }

      if (!lastDate) {
        return { group: grp, pct: 100, status: 'ready', label: 'Hazır', hoursAgo: null };
      }

      const wTime = new Date(lastDate + 'T18:00:00').getTime();
      const hoursAgo = Math.max(0, Math.round((refTime - wTime) / 3600000));
      const neededHours = (grp === 'Bacak' || grp === 'Sırt' || lastHard) ? 72 : 48;
      const pct = E.clamp(Math.round((hoursAgo / neededHours) * 100), 10, 100);
      const status = pct >= 85 ? 'ready' : pct >= 55 ? 'partial' : 'recovering';
      const label = pct >= 85 ? 'Hazır' : pct >= 55 ? 'Toparlanıyor' : 'Yorgun';
      return { group: grp, pct, status, label, hoursAgo, lastSets, lastDate };
    });
  }

  // #28 Etkili Uyarıcı Setler vs Çöp Hacim
  function getEffectiveVsJunkVolume(data, refIso) {
    const start7 = E.addDaysIso(refIso, -6);
    const recent = (data.Workouts || []).filter((w) => !w.IsRestDay && w.Date >= start7 && w.Date <= refIso);

    let warmupSets = 0;
    let workingSets = 0;
    let junkSets = 0;
    const perSessionWarnings = [];

    for (const w of recent) {
      const grpMap = {};
      for (const ex of (w.Exercises || [])) {
        const sets = E.ensureSetEntries({ ...ex });
        let exWork = 0;
        for (const s of sets) {
          if ((s.type || 'N') === 'W') warmupSets++;
          else { workingSets++; exWork++; }
        }
        const g = ex.MuscleGroup || 'Diğer';
        grpMap[g] = (grpMap[g] || 0) + exWork;
      }
      for (const [g, cnt] of Object.entries(grpMap)) {
        if (cnt > 10) {
          junkSets += (cnt - 10);
          perSessionWarnings.push(`${w.Date} • ${g}: ${cnt} çalışma seti (10 üstü yorgunluk artırır)`);
        }
      }
    }

    const effectiveSets = Math.max(0, workingSets - junkSets);
    return { warmupSets, workingSets, effectiveSets, junkSets, perSessionWarnings };
  }

  // #37 Tekrar Düşüşü Analizi (8 -> 6 -> 5)
  function getExerciseRepDropOff(ex) {
    const sets = E.ensureSetEntries({ ...ex }).filter((s) => (s.type || 'N') !== 'W');
    if (sets.length < 2) return null;
    const first = Number(sets[0].reps) || 0;
    const last = Number(sets[sets.length - 1].reps) || 0;
    if (first <= 0) return null;

    const dropPct = Math.round(((first - last) / first) * 100);
    if (dropPct >= 30) {
      return {
        severity: 'warn',
        text: `📉 Tekrar düşüşü %${dropPct} (${first}→${last}): Set arasını +30sn uzatmak sonraki seti kurtarabilir.`
      };
    }
    if (dropPct <= 0 && sets.length >= 3 && (ex.EffortFeel || '') === 'easy') {
      return {
        severity: 'good',
        text: `🚀 Setlerde hiç düşüş yok (${first}→${last}) ve kolay hissedilmiş — kilo artırma vakti!`
      };
    }
    return null;
  }

  // #16 Çift İlerleme (Double Progression)
  function getDoubleProgressionCue(ex) {
    const sets = E.ensureSetEntries({ ...ex }).filter((s) => (s.type || 'N') !== 'W');
    if (sets.length < 2) return null;
    const maxW = E.getExerciseMaxWeight(ex);
    if (maxW <= 0) return null;
    const allHit12 = sets.every((s) => (Number(s.reps) || 0) >= 12);
    if (allHit12) {
      return {
        nextWeight: E.round1(maxW + 2.5),
        text: `🎯 Tüm çalışma setleri ≥12 tekrar! Haftaya ${E.round1(maxW + 2.5)} kg (+2.5 kg) ile 8 tekrardan başlayabilirsin.`
      };
    }
    return null;
  }

  // #26 Gölge Rakip Karşılaştırması
  function getGhostSessionComparison(data, session) {
    if (!session || session.IsRestDay) return null;
    const curTitle = (session.Title || '').trim().toLowerCase();
    const candidates = (data.Workouts || [])
      .filter((w) => !w.IsRestDay && w.Date < session.Date && (w.Exercises || []).length > 0)
      .sort((a, b) => b.Date.localeCompare(a.Date));

    const prev = candidates.find((w) => (w.Title || '').trim().toLowerCase() === curTitle) || candidates[0];
    if (!prev) return null;

    const prevVol = E.calcSessionVolume(prev);
    const curVol = E.calcSessionVolume(session);
    if (prevVol <= 0) return null;

    const pct = Math.round((curVol / prevVol) * 100);
    const delta = E.round1(curVol - prevVol);
    return {
      prevDate: prev.Date,
      prevTitle: prev.Title,
      prevVol,
      curVol,
      pct,
      delta,
      beaten: curVol >= prevVol
    };
  }

  // #19 Kas Dengesi Radar Grafiği (Son 14 Gün)
  function getMuscleRadarData(data, refIso) {
    const start14 = E.addDaysIso(refIso, -13);
    const targets = { 'Göğüs': 24, 'Sırt': 28, 'Omuz': 22, 'Arka Kol': 16, 'Ön Kol': 16, 'Bacak': 20 };
    const counts = { 'Göğüs': 0, 'Sırt': 0, 'Omuz': 0, 'Arka Kol': 0, 'Ön Kol': 0, 'Bacak': 0 };

    for (const ex of (data.Workouts || []).filter((w) => !w.IsRestDay && w.Date >= start14 && w.Date <= refIso).flatMap((w) => w.Exercises || [])) {
      let g = ex.MuscleGroup || 'Göğüs';
      if (g.toLowerCase() === 'kol') {
        const nm = (ex.ExerciseName || '').toLowerCase();
        g = (nm.includes('pushdown') || nm.includes('tricep') || nm.includes('arka')) ? 'Arka Kol' : 'Ön Kol';
      }
      if (counts[g] !== undefined) {
        counts[g] += E.getExerciseSetCount(ex);
      }
    }

    return Object.keys(targets).map((k) => ({
      label: k,
      sets: counts[k],
      target: targets[k],
      norm: E.clamp(counts[k] / targets[k], 0.08, 1.0)
    }));
  }

  // #29 Zayıf Halka & Biyomekanik Güç Oranı
  function getWeakLinkAnalysis(data) {
    const prs = E.getPersonalRecords(data);
    const find1RM = (keywords) => {
      const m = prs.filter((p) => keywords.some((k) => p.exerciseName.toLowerCase().includes(k)));
      return m.length > 0 ? Math.max(...m.map((x) => x.best1RM || 0)) : 0;
    };

    const chest = find1RM(['chest press', 'bench press', 'incline']);
    const pull = find1RM(['lat pulldown', 'cable row', 'barbell row']);
    const shoulder = find1RM(['shoulder press']);
    const biceps = find1RM(['curl']);
    const triceps = find1RM(['pushdown', 'tricep', 'arka kol']);

    const notes = [];
    if (chest > 0 && pull > 0) {
      const ratio = Math.round((pull / chest) * 100);
      if (ratio < 82) {
        notes.push({ severity: 'Warning', title: `Sırt Çekiş Gücü İtişin %${ratio}'ında`, msg: `Göğüs 1RM (${chest} kg) önde gidiyor. Seated Cable Row ve Lat Pulldown'a öncelik vermek omuz sağlığını korur.` });
      } else if (ratio > 125) {
        notes.push({ severity: 'Info', title: `Sırt Gücün İtişin %${ratio}'ında (Çok Güçlü Sırt)`, msg: 'Çekiş gücün önde; Chest Press ile dengeyi koruyabilirsin.' });
      } else {
        notes.push({ severity: 'Good', title: `İtiş / Çekiş Güç Oranı Dengeli (%${ratio})`, msg: `Chest (${chest} kg) ve Sırt (${pull} kg) 1RM oranı ideal aralıkta.` });
      }
    }

    if (chest > 0 && shoulder > 0) {
      const shRatio = Math.round((shoulder / chest) * 100);
      if (shRatio < 52) {
        notes.push({ severity: 'Info', title: `Omuz Press / Göğüs Oranı %${shRatio}`, msg: 'İdeal omuz gücü genelde göğsün %55–65\'i kadardır. Shoulder Press ve Lateral Raise zayıf halkayı kapatır.' });
      }
    }

    if (biceps > 0 && triceps > 0 && biceps > triceps * 0.9) {
      notes.push({ severity: 'Info', title: 'Arka Kol Gelişim Fırsatı', msg: 'Kol hacminin 2/3\'ü arka koldan gelir. Rope Pushdown ile dengeyi artırabilirsin.' });
    }

    if (notes.length === 0) {
      notes.push({ severity: 'Info', title: 'Güç Oranı İçin Veri Toplanıyor', msg: 'Hem İtiş (Chest/Shoulder Press) hem Çekiş (Lat Pulldown/Row) kayıtları arttıkça zayıf halka analizi çıkacak.' });
    }
    return notes;
  }

  // #4 (Kilo) 7 Günlük Hareketli Ortalama Kilo
  function get7DayMovingAverageWeight(data, refIso) {
    const weights = [...(data.WeightHistory || [])].sort((a, b) => a.Date.localeCompare(b.Date));
    if (weights.length === 0) return { currentAvg: null, prevAvg: null, weeklyDelta: null, latest: null };

    const start7 = E.addDaysIso(refIso, -6);
    const prev7Start = E.addDaysIso(refIso, -13);
    const prev7End = E.addDaysIso(refIso, -7);

    const last7 = weights.filter((w) => w.Date >= start7 && w.Date <= refIso);
    const prev7 = weights.filter((w) => w.Date >= prev7Start && w.Date <= prev7End);

    const avg = (arr) => arr.length ? E.round1(arr.reduce((s, x) => s + x.WeightKg, 0) / arr.length) : null;
    const currentAvg = avg(last7) ?? weights[weights.length - 1].WeightKg;
    const prevAvg = avg(prev7);
    const weeklyDelta = (currentAvg !== null && prevAvg !== null) ? E.round1(currentAvg - prevAvg) : null;

    return { currentAvg, prevAvg, weeklyDelta, latest: weights[weights.length - 1], sampleCount: last7.length };
  }

  // #36 Kas Koruma İndeksi (Cut Dönemi Altın Göstergesi)
  function getMusclePreservationIndex(data, refIso) {
    const wAvg = get7DayMovingAverageWeight(data, refIso);
    const workouts = (data.Workouts || []).filter((w) => !w.IsRestDay && (w.Exercises || []).length > 0).sort((a, b) => a.Date.localeCompare(b.Date));
    if (workouts.length < 2 || !wAvg.latest) {
      return {
        badge: '⏳ Veri Toplanıyor',
        severity: 'Info',
        title: 'Kas Koruma İndeksi Bekleniyor',
        message: 'En az 2 antrenman ve tartı kaydı oluştuğunda vücut ağırlığına oranla güç değişimin analiz edilecek.'
      };
    }

    const firstWeight = [...data.WeightHistory].sort((a, b) => a.Date.localeCompare(b.Date))[0]?.WeightKg || data.Profile.CurrentWeightKg;
    const latestWeight = wAvg.currentAvg || wAvg.latest.WeightKg;
    const weightChange = E.round1(latestWeight - firstWeight);

    // Compare earliest vs latest common exercise 1RM
    const byEx = new Map();
    for (const w of workouts) {
      for (const ex of w.Exercises) {
        const rm = E.calcEstimated1RM(ex);
        if (rm <= 0) continue;
        const key = ex.ExerciseName.toLowerCase();
        if (!byEx.has(key)) byEx.set(key, []);
        byEx.get(key).push({ date: w.Date, rm });
      }
    }

    let upCount = 0;
    let downCount = 0;
    for (const list of byEx.values()) {
      if (list.length < 2) continue;
      const first = list[0].rm;
      const last = list[list.length - 1].rm;
      if (last >= first * 0.98) upCount++;
      else if (last < first * 0.94) downCount++;
    }

    if (weightChange < -0.2 && downCount === 0 && upCount > 0) {
      return {
        badge: '🏆 Altın Kalite Cut',
        severity: 'Good',
        title: `Kilo Düşüyor (${weightChange} kg) & Gücün Korunuyor!`,
        message: `${upCount} harekette güç korunmuş/artmış. Bu bilimsel olarak kas kaybetmeden yağ yaktığının en net kanıtı.`
      };
    }
    if (weightChange < -0.5 && downCount >= 2) {
      return {
        badge: '⚠️ Kas Kaybı Riski',
        severity: 'Warning',
        title: 'Kilo Düşerken Güç Kaybı Sinyali',
        message: `${downCount} harekette %6+ güç düşüşü var. Protein alımını artırmak veya kalori açığını biraz yumuşatmak kasını korur.`
      };
    }
    return {
      badge: '💪 Stabil İlerleme',
      severity: 'Info',
      title: 'Güç ve Kilo Dengeli İzleniyor',
      message: `${upCount} harekette gücün stabil/artışta. Haftalık tartı + set kayıtları arttıkça net Cut skoru oluşacak.`
    };
  }

  // #15 Aşırı Yüklenme & Deload Dedektörü
  function getDeloadStatus(data, refIso) {
    const start14 = E.addDaysIso(refIso, -13);
    const recent = (data.Workouts || []).filter((w) => !w.IsRestDay && w.Date >= start14 && w.Date <= refIso);
    if (recent.length < 4) {
      return { needed: false, severity: 'Good', title: 'Toparlanma Yükü Sağlıklı', message: 'Henüz aşırı yüklenme veya Deload ihtiyacı sinyali yok.' };
    }

    const lowEnergy = recent.filter((w) => (w.EnergyRating || 4) <= 2).length;
    const allEx = recent.flatMap((w) => w.Exercises || []);
    const failureEx = allEx.filter((ex) => ex.EffortFeel === 'failure').length;
    const failureRatio = allEx.length > 0 ? failureEx / allEx.length : 0;

    if (lowEnergy >= 2 || (recent.length >= 6 && failureRatio >= 0.45)) {
      return {
        needed: true,
        severity: 'Warning',
        title: '⚠️ Deload (Hafifletme Haftası) Önerisi',
        message: `Son ${recent.length} antrenmanda yüksek tükeniş (%${Math.round(failureRatio * 100)}) veya düşük enerji saptandı. 4–5 gün %70 kiloyla hafif çalışmak yeni rekorların önünü açar.`
      };
    }
    return {
      needed: false,
      severity: 'Good',
      title: '🟢 Sinir Sistemi & Yük Dengeli',
      message: `Son 14 günde ${recent.length} antrenman kaydedildi. Yorgunluk birikimi güvenli aralıkta.`
    };
  }

  // #38 Kök Sebep Dedektifi (Son antrenman gücünü önceki 48 saatle çaprazlar)
  function getRootCauseDetective(data, refIso) {
    const recent = (data.Workouts || []).filter((w) => !w.IsRestDay && w.Date <= refIso && (w.Exercises || []).length > 0).sort((a, b) => b.Date.localeCompare(a.Date));
    if (recent.length === 0) return null;
    const last = recent[0];
    const prevDayIso = E.addDaysIso(last.Date, -1);
    const prev2Iso = E.addDaysIso(last.Date, -2);
    const stats = E.getRecent7DayNutritionStats(data, last.Date);
    const sumBefore = E.getDailySummary(data, prevDayIso);
    const sumSame = E.getDailySummary(data, last.Date);
    const hadRestBefore = (data.Workouts || []).some((w) => w.Date === prevDayIso && w.IsRestDay);

    const clues = [];
    if (stats.loggedDays >= 2 && sumBefore.calories > 0 && sumBefore.carbG < stats.avgCarb * 0.72) {
      clues.push(`Antrenmandan 1 gün önce karbonhidratın ortalamanın altındaydı (${sumBefore.carbG}g vs ort. ${stats.avgCarb}g).`);
    }
    if (hadRestBefore) {
      clues.push('Önceki gün ☕ OFF yapmış olman toparlanmana destek vermiş.');
    }
    if (sumSame.waterMl > 0 && sumSame.waterMl < 1500) {
      clues.push(`Antrenman günü su alımı düşük görünüyor (${sumSame.waterMl} ml).`);
    }
    if (clues.length === 0) {
      clues.push(`Son seans (${last.Date} • ${last.Title}): Toplam ${E.calcSessionVolume(last)} kg hacim. Önceki günlerle beslenme dengen normal görünüyor.`);
    }
    return clues.join(' ');
  }

  // #7 Gerçek Metabolizma (TDEE) & Varış Tarihi Motoru
  function getRealTdeeAndEta(data, refIso) {
    const weights = [...(data.WeightHistory || [])].sort((a, b) => a.Date.localeCompare(b.Date));
    const mealDaysMap = new Map();
    for (const m of (data.Meals || [])) {
      mealDaysMap.set(m.Date, (mealDaysMap.get(m.Date) || 0) + (m.Calories || 0));
    }

    if (weights.length < 2 || mealDaysMap.size < 7) {
      return {
        ready: false,
        daysHave: mealDaysMap.size,
        weightsHave: weights.length,
        realTdee: null,
        etaText: `Gerçek metabolizma ölçümü için en az 7 gün yemek (${mealDaysMap.size}/7) ve 2+ tartı (${weights.length}/2) bekleniyor.`
      };
    }

    const firstW = weights[0];
    const lastW = weights[weights.length - 1];
    const spanDays = Math.max(1, Math.round((new Date(lastW.Date) - new Date(firstW.Date)) / 86400000));
    if (spanDays < 6) {
      return {
        ready: false,
        daysHave: mealDaysMap.size,
        weightsHave: weights.length,
        realTdee: null,
        etaText: `İlk ve son tartı arasında şu an ${spanDays} gün var; 7+ gün olunca gerçek TDEE hesaplanacak.`
      };
    }

    const windowMeals = [...mealDaysMap.entries()].filter(([d]) => d >= firstW.Date && d <= lastW.Date).map(([, c]) => c);
    const avgCal = windowMeals.length > 0
      ? Math.round(windowMeals.reduce((s, c) => s + c, 0) / windowMeals.length)
      : E.getRecent7DayNutritionStats(data, refIso).avgCal;

    const totalKgDelta = lastW.WeightKg - firstW.WeightKg;
    const dailyBalance = (totalKgDelta * 7700) / spanDays;
    const realTdee = Math.round(avgCal - dailyBalance);
    const weeklyRate = E.round1((totalKgDelta / spanDays) * 7);

    const targetW = Number(data.Profile.TargetWeightKg) || lastW.WeightKg;
    const remainingKg = targetW - lastW.WeightKg;
    let etaText = `Ölçülen Gerçek TDEE: ~${realTdee} kcal/gün (Ort. ${avgCal} kcal, hız ${weeklyRate >= 0 ? '+' : ''}${weeklyRate} kg/hafta).`;

    if (Math.abs(remainingKg) < 0.2) {
      etaText += ' 🎉 Hedef kilondasın!';
    } else if ((remainingKg < 0 && weeklyRate < -0.05) || (remainingKg > 0 && weeklyRate > 0.05)) {
      const weeks = Math.max(1, Math.round(Math.abs(remainingKg / weeklyRate)));
      const etaDate = E.addDaysIso(refIso, weeks * 7);
      etaText += ` Bu hızla ${targetW} kg hedefine tahmini ${weeks} hafta (${etaDate}).`;
    } else {
      etaText += ` Hedefin ${targetW} kg (mevcut tempo ile yatay seyrediyor).`;
    }

    return { ready: true, realTdee, avgCal, weeklyRate, etaText, spanDays };
  }

  // #20 Esnek Haftalık Kalori Bütçesi
  function getWeeklyCalorieBudget(data, refIso) {
    const { monday } = E.getWeekBounds(refIso);
    const names = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
    const days = [];
    let totalCal = 0;
    let logged = 0;

    for (let i = 0; i < 7; i++) {
      const dt = new Date(monday);
      dt.setDate(monday.getDate() + i);
      const iso = E.toIsoDate(dt);
      const sum = E.getDailySummary(data, iso);
      if (sum.calories > 0) {
        totalCal += sum.calories;
        logged++;
      }
      days.push({ name: names[i], iso, calories: sum.calories, isToday: iso === refIso });
    }

    const avgLogged = logged > 0 ? Math.round(totalCal / logged) : 0;
    const maxDay = Math.max(2000, ...days.map((d) => d.calories));
    return { days, totalCal, avgLogged, logged, maxDay };
  }

  // #42 Spor Günü vs OFF Günü Beslenme
  function getGymVsOffNutrition(data, refIso) {
    const start30 = E.addDaysIso(refIso, -29);
    const gymDates = new Set((data.Workouts || []).filter((w) => !w.IsRestDay && w.Date >= start30).map((w) => w.Date));
    const mealByDate = new Map();
    for (const m of (data.Meals || []).filter((x) => x.Date >= start30 && x.Date <= refIso)) {
      if (!mealByDate.has(m.Date)) mealByDate.set(m.Date, { cal: 0, prot: 0, carb: 0, fat: 0 });
      const r = mealByDate.get(m.Date);
      r.cal += m.Calories || 0;
      r.prot += m.ProteinG || 0;
      r.carb += m.CarbG || 0;
      r.fat += m.FatG || 0;
    }

    const gymArr = [], offArr = [];
    for (const [d, row] of mealByDate.entries()) {
      if (gymDates.has(d)) gymArr.push(row);
      else offArr.push(row);
    }

    const avgGroup = (arr) => {
      if (arr.length === 0) return { days: 0, cal: 0, prot: 0, carb: 0, fat: 0 };
      return {
        days: arr.length,
        cal: Math.round(arr.reduce((s, x) => s + x.cal, 0) / arr.length),
        prot: E.round1(arr.reduce((s, x) => s + x.prot, 0) / arr.length),
        carb: E.round1(arr.reduce((s, x) => s + x.carb, 0) / arr.length),
        fat: E.round1(arr.reduce((s, x) => s + x.fat, 0) / arr.length)
      };
    };

    return { gym: avgGroup(gymArr), off: avgGroup(offArr) };
  }

  // #33 Öğrenci Dostu Protein/TL & Bütçe
  function getFoodPricesList(data) {
    const saved = data.Profile && data.Profile.FoodPrices ? data.Profile.FoodPrices : {};
    return DEFAULT_FOOD_PRICES.map((item) => ({
      ...item,
      priceTl: saved[item.key] !== undefined ? Number(saved[item.key]) : item.priceTl
    }));
  }

  function getProteinBudgetAnalysis(data, refIso) {
    const prices = getFoodPricesList(data);
    const ranking = prices.map((p) => ({
      ...p,
      tlPer100gProtein: p.proteinPerPackG > 0 ? E.round1((p.priceTl / p.proteinPerPackG) * 100) : 999
    })).sort((a, b) => a.tlPer100gProtein - b.tlPer100gProtein);

    const start7 = E.addDaysIso(refIso, -6);
    const weekMeals = (data.Meals || []).filter((m) => m.Date >= start7 && m.Date <= refIso);
    let weekEstimatedTl = 0;

    for (const m of weekMeals) {
      const fn = (m.FoodName || '').toLowerCase();
      if (fn.includes('tantuni')) { weekEstimatedTl += prices.find((x) => x.key === 'tantuni').priceTl; continue; }
      if (fn.includes('waspco') || fn.includes('protein bar')) { weekEstimatedTl += prices.find((x) => x.key === 'waspco').priceTl; continue; }
      if (fn.includes('yulaf')) { weekEstimatedTl += Math.round(prices.find((x) => x.key === 'whey').priceTl / 16 + 18); continue; }
      if (fn.includes('tavuk')) { weekEstimatedTl += Math.round((prices.find((x) => x.key === 'tavuk').priceTl * 0.35) + 12); continue; }
      if (fn.includes('mocha') || fn.includes('latte') || fn.includes('macchiato')) { weekEstimatedTl += prices.find((x) => x.key === 'kahve').priceTl; continue; }
      weekEstimatedTl += Math.round((m.Calories || 300) * 0.14);
    }

    return { ranking, weekEstimatedTl: Math.round(weekEstimatedTl), monthEstimatedTl: Math.round(weekEstimatedTl * 4.3) };
  }

  // #39 7 Günlük Kişisel Vücut Deneyi
  function evaluateExperiment(data, exp, refIso) {
    if (!exp || !exp.startDate) return null;
    const endIso = E.addDaysIso(exp.startDate, 6);
    const baseStart = E.addDaysIso(exp.startDate, -14);
    const baseEnd = E.addDaysIso(exp.startDate, -1);

    const summarizeRange = (fromIso, toIso) => {
      const ws = (data.Workouts || []).filter((w) => !w.IsRestDay && w.Date >= fromIso && w.Date <= toIso);
      const vols = ws.map((w) => E.calcSessionVolume(w));
      const allSets = ws.flatMap((w) => (w.Exercises || []).flatMap((ex) => E.ensureSetEntries({ ...ex }).filter((s) => (s.type || 'N') !== 'W')));
      const avgVol = vols.length ? Math.round(vols.reduce((s, v) => s + v, 0) / vols.length) : 0;
      const avgReps = allSets.length ? E.round1(allSets.reduce((s, st) => s + (Number(st.reps) || 0), 0) / allSets.length) : 0;
      const avgEnergy = ws.length ? E.round1(ws.reduce((s, w) => s + (w.EnergyRating || 4), 0) / ws.length) : 0;
      return { workoutDays: ws.length, avgVol, avgReps, avgEnergy };
    };

    const elapsed = Math.max(1, Math.min(7, Math.round((new Date(refIso) - new Date(exp.startDate)) / 86400000) + 1));
    const cur = summarizeRange(exp.startDate, endIso < refIso ? endIso : refIso);
    const base = summarizeRange(baseStart, baseEnd);

    let verdict = 'Veri toplanıyor...';
    if (cur.workoutDays > 0 && base.workoutDays > 0 && base.avgVol > 0) {
      const volPct = E.round1(((cur.avgVol - base.avgVol) / base.avgVol) * 100);
      verdict = `Ortalama seans hacmi ${volPct >= 0 ? '+' : ''}%${volPct} • Set başı tekrar: ${base.avgReps} → ${cur.avgReps}`;
    } else if (cur.workoutDays > 0) {
      verdict = `Deney sırasında ${cur.workoutDays} antrenman: Ort. ${cur.avgVol} kg hacim • ${cur.avgReps} tek/set.`;
    }
    return { elapsed, isFinished: refIso >= endIso, cur, base, verdict, endIso };
  }

  // #6 Haftalık Sporcu Kartı & #35 30 Günlük Zaman Makinesi
  function getWeeklyAthleteCardData(data, refIso) {
    const { startIso, endIso } = E.getWeekBounds(refIso);
    const ws = (data.Workouts || []).filter((w) => !w.IsRestDay && w.Date >= startIso && w.Date <= endIso);
    const totalTonnage = Math.round(ws.reduce((s, w) => s + E.calcSessionVolume(w), 0));
    const totalSets = ws.reduce((s, w) => s + E.calcSessionSets(w), 0);
    const cars = E.round1(totalTonnage / 1400);
    const stats7 = E.getRecent7DayNutritionStats(data, refIso);
    const prs = E.getPersonalRecords(data);
    const topMove = prs.length > 0 ? `${prs[0].exerciseName} (${prs[0].maxWeightKg} kg)` : 'Henüz yok';

    return {
      startIso,
      endIso,
      workoutCount: ws.length,
      offCount: E.getWeeklyRestDayCount(data, refIso),
      totalSets,
      totalTonnage,
      cars,
      avgCal: stats7.avgCal,
      avgProt: stats7.avgProt,
      topMove
    };
  }

  function getMonthlyTimeMachineData(data, refIso) {
    const start30 = E.addDaysIso(refIso, -29);
    const ws = (data.Workouts || []).filter((w) => !w.IsRestDay && w.Date >= start30 && w.Date <= refIso);
    const totalTonnage = Math.round(ws.reduce((s, w) => s + E.calcSessionVolume(w), 0));

    const weights = [...(data.WeightHistory || [])].filter((w) => w.Date >= start30 && w.Date <= refIso).sort((a, b) => a.Date.localeCompare(b.Date));
    const weightDelta = weights.length >= 2 ? E.round1(weights[weights.length - 1].WeightKg - weights[0].WeightKg) : null;

    const exMap = new Map();
    for (const w of ws.sort((a, b) => a.Date.localeCompare(b.Date))) {
      for (const ex of (w.Exercises || [])) {
        const mw = E.getExerciseMaxWeight(ex);
        if (mw <= 0) continue;
        const k = ex.ExerciseName;
        if (!exMap.has(k)) exMap.set(k, { first: mw, last: mw });
        else exMap.get(k).last = mw;
      }
    }
    const topGains = [...exMap.entries()]
      .map(([name, v]) => ({ name, diff: E.round1(v.last - v.first), first: v.first, last: v.last }))
      .filter((x) => x.diff > 0)
      .sort((a, b) => b.diff - a.diff)
      .slice(0, 3);

    return { workoutCount: ws.length, totalTonnage, weightDelta, topGains };
  }

  return {
    DEFAULT_FOOD_PRICES,
    getSmartRestSeconds,
    getMuscleRecoveryMap,
    getEffectiveVsJunkVolume,
    getExerciseRepDropOff,
    getDoubleProgressionCue,
    getGhostSessionComparison,
    getMuscleRadarData,
    getWeakLinkAnalysis,
    get7DayMovingAverageWeight,
    getMusclePreservationIndex,
    getDeloadStatus,
    getRootCauseDetective,
    getRealTdeeAndEta,
    getWeeklyCalorieBudget,
    getGymVsOffNutrition,
    getFoodPricesList,
    getProteinBudgetAnalysis,
    evaluateExperiment,
    getWeeklyAthleteCardData,
    getMonthlyTimeMachineData
  };
})();
