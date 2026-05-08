function parseCsv(str) {
  if (!str) return [];
  return String(str)
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
}

function normalizeCity(city) {
  if (!city) return '';
  return String(city).trim().replace(/市$/, '').toLowerCase();
}

function asCitySet(...values) {
  const set = new Set();
  values.forEach((v) => {
    parseCsv(v).forEach((x) => set.add(normalizeCity(x)));
  });
  return set;
}

function isHangzhou(city) {
  const c = normalizeCity(city);
  return c === '杭州' || c === 'hangzhou';
}

function includesHangzhou(str) {
  return parseCsv(str).some((x) => isHangzhou(x));
}

function freqValue(freq) {
  const map = {
    weekly: 4,
    biweekly: 2,
    monthly: 1,
    flexible: 3
  };
  return map[freq] || 2;
}

function daysUntil(dateStr) {
  if (!dateStr) return null;
  const t = new Date(dateStr).getTime();
  if (Number.isNaN(t)) return null;
  return (t - Date.now()) / (1000 * 60 * 60 * 24);
}

function hasOverlap(setA, setB) {
  for (const item of setA) {
    if (setB.has(item)) return true;
  }
  return false;
}

function evaluateMatch(me, candidate) {
  let score = 0;

  const myCity = normalizeCity(me.current_city);
  const candidateCity = normalizeCity(candidate.current_city);

  const sameCity = Boolean(myCity && candidateCity && myCity === candidateCity);

  const myTargetCities = asCitySet(me.target_cities);
  const candidateTargetCities = asCitySet(candidate.target_cities);
  const myFutureCities = asCitySet(me.future_cities);
  const candidateFutureCities = asCitySet(candidate.future_cities);

  const cityCrossMatch =
    myTargetCities.has(candidateCity) ||
    candidateTargetCities.has(myCity) ||
    hasOverlap(myFutureCities, candidateFutureCities) ||
    myFutureCities.has(candidateCity) ||
    candidateFutureCities.has(myCity);

  const bothAcceptLongDistance = Boolean(me.accepts_long_distance && candidate.accepts_long_distance);

  const myReachCities = asCitySet(me.target_cities, me.future_cities, me.current_city);
  const candidateReachCities = asCitySet(
    candidate.target_cities,
    candidate.future_cities,
    candidate.current_city
  );

  const travelFeasible =
    sameCity ||
    myReachCities.has(candidateCity) ||
    candidateReachCities.has(myCity) ||
    hasOverlap(myReachCities, candidateReachCities);

  const myMaxTravel = Number(me.max_travel_hours || 0);
  const candidateMaxTravel = Number(candidate.max_travel_hours || 0);
  const avgMaxTravel = (myMaxTravel + candidateMaxTravel) / 2;

  const freqA = freqValue(me.meet_frequency);
  const freqB = freqValue(candidate.meet_frequency);
  const freqDiff = Math.abs(freqA - freqB);
  const timeFrequencyScore = freqDiff === 0 ? 12 : freqDiff <= 1 ? 8 : 4;

  const mySlots = asCitySet(me.availability_slots);
  const candidateSlots = asCitySet(candidate.availability_slots);
  const timeSlotOverlap = hasOverlap(mySlots, candidateSlots);

  const myHangzhouPlan = includesHangzhou(me.future_cities) || isHangzhou(me.current_city);
  const candidateHangzhouPlan = includesHangzhou(candidate.future_cities) || isHangzhou(candidate.current_city);

  const meReturnDays = daysUntil(me.next_hangzhou_date);
  const candidateReturnDays = daysUntil(candidate.next_hangzhou_date);

  let hangzhouDateOverlap = false;
  if (meReturnDays !== null && candidateReturnDays !== null) {
    if (meReturnDays >= -3 && candidateReturnDays >= -3) {
      hangzhouDateOverlap = Math.abs(meReturnDays - candidateReturnDays) <= 14;
    }
  }

  const hasHangzhouOverlap =
    (myHangzhouPlan && candidateHangzhouPlan) ||
    hangzhouDateOverlap ||
    (myHangzhouPlan && isHangzhou(candidate.current_city)) ||
    (candidateHangzhouPlan && isHangzhou(me.current_city));

  if (me.relationship_goal && candidate.relationship_goal) {
    score += me.relationship_goal === candidate.relationship_goal ? 24 : 8;
  }

  if (sameCity) {
    score += 20;
  } else {
    if (cityCrossMatch) score += 14;
    if (bothAcceptLongDistance) score += 6;
  }

  if (travelFeasible) {
    if (avgMaxTravel >= 5) score += 16;
    else if (avgMaxTravel >= 3) score += 12;
    else score += 8;
  }

  score += timeFrequencyScore;
  if (timeSlotOverlap) score += 8;

  if (hasHangzhouOverlap) {
    score += hangzhouDateOverlap ? 12 : 7;
  }

  if (me.campus_or_institute && candidate.campus_or_institute) {
    if (me.campus_or_institute === candidate.campus_or_institute) score += 8;
  }

  const currentYear = new Date().getFullYear();
  if (me.birth_year && candidate.birth_year) {
    const meAge = currentYear - me.birth_year;
    const candidateAge = currentYear - candidate.birth_year;
    const gap = Math.abs(meAge - candidateAge);
    if (gap <= 2) score += 8;
    else if (gap <= 5) score += 5;
    else score += 2;
  }

  if (candidate.last_active_at) {
    const days = (Date.now() - new Date(candidate.last_active_at).getTime()) / (1000 * 60 * 60 * 24);
    if (days <= 1) score += 8;
    else if (days <= 7) score += 5;
    else score += 1;
  }

  return {
    score,
    flags: {
      same_city: sameCity,
      cross_city_reachable: travelFeasible,
      hangzhou_overlap: hasHangzhouOverlap,
      time_overlap: timeSlotOverlap || freqDiff <= 1
    }
  };
}

module.exports = { evaluateMatch };
