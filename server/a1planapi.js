// A1PlanAPI Integration Service (https://a1planapi.com/documentation)
// Live Base URL: https://a1planapi.com/planapi
// Sandbox Base URL: https://a1planapi.com/sandbox_api (username=sandbox, pwd=sandbox123)

const https = require('https');

const A1PLAN_LIVE_BASE = 'https://a1planapi.com/planapi';
const A1PLAN_SANDBOX_BASE = 'https://a1planapi.com/sandbox_api';

// Official A1PlanAPI Circle Code -> Internal Circle Name & A1Topup Circle Code
const A1PLAN_CIRCLE_MAP = {
  '10': { name: 'Delhi NCR', a1topupCode: '5' },
  '97': { name: 'UP West', a1topupCode: '11' },
  '02': { name: 'Punjab', a1topupCode: '1' },
  '2':  { name: 'Punjab', a1topupCode: '1' },
  '03': { name: 'Himachal Pradesh', a1topupCode: '21' },
  '3':  { name: 'Himachal Pradesh', a1topupCode: '21' },
  '96': { name: 'Haryana', a1topupCode: '20' },
  '55': { name: 'Jammu & Kashmir', a1topupCode: '25' },
  '54': { name: 'UP East', a1topupCode: '10' },
  '92': { name: 'Mumbai', a1topupCode: '3' },
  '90': { name: 'Maharashtra & Goa', a1topupCode: '4' },
  '98': { name: 'Gujarat', a1topupCode: '12' },
  '93': { name: 'Madhya Pradesh & Chhattisgarh', a1topupCode: '16' },
  '70': { name: 'Rajasthan', a1topupCode: '18' },
  '31': { name: 'Kolkata', a1topupCode: '6' },
  '51': { name: 'West Bengal', a1topupCode: '2' },
  '53': { name: 'Odisha', a1topupCode: '23' },
  '56': { name: 'Assam', a1topupCode: '24' },
  '16': { name: 'North East', a1topupCode: '26' },
  '52': { name: 'Bihar', a1topupCode: '17' },
  '06': { name: 'Karnataka', a1topupCode: '9' },
  '6':  { name: 'Karnataka', a1topupCode: '9' },
  '40': { name: 'Chennai', a1topupCode: '7' },
  '94': { name: 'Tamil Nadu', a1topupCode: '8' },
  '95': { name: 'Kerala', a1topupCode: '14' },
  '49': { name: 'Andhra Pradesh & Telangana', a1topupCode: '13' },
  '99': { name: 'West Bengal', a1topupCode: '2' },
  '100': { name: 'North East', a1topupCode: '26' },
  '101': { name: 'Chhattisgarh', a1topupCode: '27' },
  '102': { name: 'Maharashtra & Goa', a1topupCode: '4' },
  '103': { name: 'North East', a1topupCode: '26' },
  '104': { name: 'North East', a1topupCode: '26' },
  '105': { name: 'Jharkhand', a1topupCode: '22' },
  '106': { name: 'North East', a1topupCode: '26' }
};

// Reverse map: A1Topup circle code -> A1PlanAPI circle code
const A1TOPUP_TO_PLAN_CIRCLE = {
  '1': '02', '2': '51', '3': '92', '4': '90', '5': '10',
  '6': '31', '7': '40', '8': '94', '9': '06', '10': '54',
  '11': '97', '12': '98', '13': '49', '14': '95', '16': '93',
  '17': '52', '18': '70', '20': '96', '21': '03', '22': '105',
  '23': '53', '24': '56', '25': '55', '26': '16', '27': '101'
};

function httpGetJson(fullUrl, timeoutMs = 8500) {
  return new Promise((resolve) => {
    try {
      const req = https.get(fullUrl, { timeout: timeoutMs }, (res) => {
        let raw = '';
        res.on('data', c => raw += c);
        res.on('end', () => {
          try {
            const parsed = JSON.parse(raw);
            resolve({ ok: true, data: parsed });
          } catch (e) {
            resolve({ ok: false, error: 'Invalid JSON from A1PlanAPI', raw: raw.slice(0, 200) });
          }
        });
      });
      req.on('timeout', () => {
        req.destroy();
        resolve({ ok: false, error: 'A1PlanAPI request timeout' });
      });
      req.on('error', (err) => {
        resolve({ ok: false, error: err.message });
      });
    } catch (e) {
      resolve({ ok: false, error: e.message });
    }
  });
}

function getEndpointUrl(cfg, endpoint, params = {}) {
  const mode = (cfg && cfg.mode) || 'sandbox';
  const isSandbox = mode === 'sandbox' || !cfg || !cfg.username || !cfg.pwd;
  const base = isSandbox ? A1PLAN_SANDBOX_BASE : A1PLAN_LIVE_BASE;
  const username = isSandbox ? 'sandbox' : cfg.username;
  const pwd = isSandbox ? 'sandbox123' : cfg.pwd;
  const qs = new URLSearchParams({ username, pwd, ...params });
  return { url: `${base}/${endpoint}?${qs.toString()}`, mode: isSandbox ? 'sandbox' : 'live' };
}

function isApiSuccess(d) {
  if (!d || typeof d !== 'object') return false;
  const err = d.ERROR !== undefined ? String(d.ERROR) : (d.error !== undefined ? String(d.error) : '0');
  if (err === '1') return false;
  if (d.STATUS !== undefined && String(d.STATUS) === '0' && !d.RDATA && !d.DATA && !d.BILLDEATILS) return false;
  return true;
}

async function operatorCircleFetch(cfg, mobileno) {
  const clean = String(mobileno || '').replace(/\D/g, '').slice(-10);
  if (clean.length !== 10) return { success: false, error: '10-digit mobile number required' };
  const { url, mode } = getEndpointUrl(cfg, 'operatorCircleFetch', { mobileno: clean });
  const res = await httpGetJson(url);
  if (!res.ok || !isApiSuccess(res.data)) {
    return { success: false, mode, error: (res.data && (res.data.Message || res.data.MESSAGE)) || res.error || 'Lookup failed' };
  }
  const d = res.data;
  const planCircleCode = String(d.CircleCode || '');
  const mappedCircle = A1PLAN_CIRCLE_MAP[planCircleCode];
  return {
    success: true,
    mode,
    mobile: d.Mobile || clean,
    operatorName: d.Operator || 'Reliance Jio',
    operatorCode: d.OpCode || 'RC',
    circleName: (mappedCircle && mappedCircle.name) || d.Circle || 'India',
    planCircleCode,
    circleCode: (mappedCircle && mappedCircle.a1topupCode) || planCircleCode || '13'
  };
}

function normalizePlansRdata(rdata) {
  const plans = [];
  if (!rdata || typeof rdata !== 'object') return plans;
  for (const [catName, list] of Object.entries(rdata)) {
    if (!Array.isArray(list)) continue;
    let normCat = 'Popular';
    const low = catName.toLowerCase();
    if (low.includes('5g') || low.includes('unlimited') || low.includes('combo') || low.includes('smart')) normCat = 'Unlimited 5G';
    else if (low.includes('data')) normCat = 'Data';
    else if (low.includes('topup') || low.includes('talktime')) normCat = 'Topup';
    else if (low.includes('roam')) normCat = 'Roaming';

    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const amt = parseFloat(item.rs || item.amount || item.price || 0);
      if (!amt) continue;
      const desc = String(item.desc || item.ofrtext || item.Detail || 'Recharge Pack').trim();
      const validity = String(item.validity || item.Validity || 'Validity as per pack').trim();
      plans.push({
        amount: amt,
        validity,
        data: normCat === 'Data' ? 'Data Pack' : (desc.match(/\d+(?:\.\d+)?\s*(?:GB|MB)\s*(?:\/\s*day)?/i)?.[0] || catName),
        calls: normCat === 'Data' ? 'Data Only' : 'Unlimited Calls',
        desc,
        category: normCat,
        rawCategory: catName
      });
    }
  }
  // Deduplicate by amount keeping richest desc
  const byAmt = new Map();
  for (const p of plans) {
    if (!byAmt.has(p.amount)) byAmt.set(p.amount, p);
  }
  return Array.from(byAmt.values()).sort((a, b) => a.amount - b.amount);
}

async function planFetch(cfg, operatorcode, circleCodeInput) {
  const op = String(operatorcode || 'RC').trim();
  const planCircle = A1TOPUP_TO_PLAN_CIRCLE[String(circleCodeInput)] || String(circleCodeInput || '49');
  const { url, mode } = getEndpointUrl(cfg, 'planFetch', { operatorcode: op, circle: planCircle });
  const res = await httpGetJson(url);
  if (!res.ok || !isApiSuccess(res.data)) {
    return { success: false, mode, error: (res.data && (res.data.Message || res.data.MESSAGE)) || res.error || 'Plan fetch failed' };
  }
  const plans = normalizePlansRdata(res.data.RDATA);
  return {
    success: true,
    mode,
    operator: res.data.Operator || op,
    circle: res.data.Circle || planCircle,
    plans
  };
}

async function rofferCheck(cfg, operatorcode, mobileno) {
  const clean = String(mobileno || '').replace(/\D/g, '').slice(-10);
  const op = String(operatorcode || 'RC').trim();
  if (clean.length !== 10) return { success: false, error: '10-digit mobile required' };
  const { url, mode } = getEndpointUrl(cfg, 'rofferCheck', { operatorcode: op, mobileno: clean });
  const res = await httpGetJson(url);
  if (!res.ok || !isApiSuccess(res.data)) {
    return { success: false, mode, error: (res.data && (res.data.Message || res.data.MESSAGE)) || res.error || 'R-Offer check failed' };
  }
  const list = Array.isArray(res.data.RDATA) ? res.data.RDATA : [];
  const offers = list.map(o => ({
    amount: parseFloat(o.price || o.rs || 0),
    desc: String(o.ofrtext || o.desc || '').trim(),
    validity: 'Special R-Offer',
    data: 'Exclusive Offer',
    calls: 'Personalized Plan',
    category: 'R-Offer'
  })).filter(o => o.amount > 0);
  return { success: true, mode, mobile: clean, offers };
}

async function dthOperatorCheck(cfg, dthnumber) {
  const clean = String(dthnumber || '').replace(/\s+/g, '');
  if (!clean) return { success: false, error: 'DTH number required' };
  const { url, mode } = getEndpointUrl(cfg, 'dthOperatorCheck', { dthnumber: clean });
  const res = await httpGetJson(url);
  if (!res.ok || !isApiSuccess(res.data)) {
    return { success: false, mode, error: (res.data && res.data.Message) || res.error || 'DTH lookup failed' };
  }
  return {
    success: true,
    mode,
    dthNumber: res.data.DthNumber || clean,
    operatorName: res.data.DthName || 'DTH',
    operatorCode: res.data.DthOpCode || 'TTV'
  };
}

async function dthInfoCheck(cfg, operatorcode, mobileno) {
  const clean = String(mobileno || '').replace(/\s+/g, '');
  const { url, mode } = getEndpointUrl(cfg, 'dthInfoCheck', { operatorcode: operatorcode || 'TTV', mobileno: clean });
  const res = await httpGetJson(url);
  if (!res.ok || !isApiSuccess(res.data)) {
    return { success: false, mode, error: (res.data && res.data.Message) || res.error || 'DTH info failed' };
  }
  const info = res.data.DATA || {};
  return {
    success: true,
    mode,
    billDetails: {
      customerName: info.Name || 'DTH Subscriber',
      vcNumber: info.VC || clean,
      balance: info.Balance || '0',
      pinCode: info['PIN Code'] || info.PinCode || '',
      dueAmount: info.MonthlyRecharge || info.PlanAmount || ''
    }
  };
}

async function dthPlanFetch(cfg, operatorcode) {
  const { url, mode } = getEndpointUrl(cfg, 'dthPlanFetch', { operatorcode: operatorcode || 'TTV' });
  const res = await httpGetJson(url);
  if (!res.ok || !isApiSuccess(res.data)) {
    return { success: false, mode, error: (res.data && res.data.Message) || res.error || 'DTH plan fetch failed' };
  }
  return { success: true, mode, operator: res.data.Operator || operatorcode, rdata: res.data.RDATA || {} };
}

async function fetchUtilityBill(cfg, service, operatorcode, billnumber, optional1 = '') {
  const svcLow = String(service || '').toLowerCase();
  let endpoint = 'electricityBillFetch';
  let params = { operatorcode, billnumber, optional1: optional1 || '', optional2: '', optional3: '' };

  if (svcLow.includes('postpaid')) {
    endpoint = 'postpaidBillFetch';
    params = { operatorcode, mobileno: billnumber };
  } else if (svcLow.includes('fastag')) {
    endpoint = 'fastagBillFetch';
    params = { operatorcode, vehicleno: billnumber };
  } else if (svcLow.includes('dth')) {
    return dthInfoCheck(cfg, operatorcode, billnumber);
  }

  // Note: Bill fetch APIs are live-only in A1PlanAPI docs
  if (!cfg || !cfg.username || !cfg.pwd) {
    return { success: false, error: 'Configure live A1PlanAPI username & password in Admin Panel to fetch live bills.' };
  }
  const qs = new URLSearchParams({ username: cfg.username, pwd: cfg.pwd, ...params });
  const url = `${A1PLAN_LIVE_BASE}/${endpoint}?${qs.toString()}`;
  const res = await httpGetJson(url);
  if (!res.ok || !isApiSuccess(res.data)) {
    return { success: false, error: (res.data && (res.data.Message || res.data.MESSAGE)) || res.error || 'Bill fetch failed' };
  }
  // Upstream key is spelled BILLDEATILS in A1PlanAPI docs
  const bd = res.data.BILLDEATILS || res.data.BILLDETAILS || res.data.DATA || {};
  return {
    success: true,
    mode: 'live',
    billDetails: {
      customerName: bd.Name || 'Customer',
      dueAmount: parseFloat(bd.DueAmount || 0) || 0,
      dueDate: bd.DueDate || 'NA',
      billDate: bd.BillDate || 'NA',
      billNumber: bd.BillNumber || billnumber,
      balance: bd.Balance || '0'
    }
  };
}

async function usageStatus(cfg) {
  const { url, mode } = getEndpointUrl(cfg, 'usageStatus', {});
  const res = await httpGetJson(url);
  if (!res.ok || !isApiSuccess(res.data)) {
    return { success: false, mode, error: (res.data && res.data.Message) || res.error || 'Usage check failed' };
  }
  return { success: true, mode, ...res.data };
}

module.exports = {
  A1PLAN_CIRCLE_MAP,
  A1TOPUP_TO_PLAN_CIRCLE,
  operatorCircleFetch,
  planFetch,
  rofferCheck,
  dthOperatorCheck,
  dthInfoCheck,
  dthPlanFetch,
  fetchUtilityBill,
  usageStatus
};
