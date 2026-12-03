const https = require('https');

/**
 * A1Topup Recharge & Bill Payment API Service
 * Docs: https://github.com/A1topup/a1topup-recharge-api
 * Live Base:    https://business.a1topup.com/recharge/
 * Sandbox Base: https://business.a1topup.com/sandbox/
 */

const CIRCLES = [
  { code: '0', name: 'All India / Auto' },
  { code: '1', name: 'Andhra Pradesh & Telangana' },
  { code: '2', name: 'Assam' },
  { code: '3', name: 'Bihar & Jharkhand' },
  { code: '4', name: 'Chennai' },
  { code: '5', name: 'Delhi NCR' },
  { code: '6', name: 'Gujarat' },
  { code: '7', name: 'Haryana' },
  { code: '8', name: 'Himachal Pradesh' },
  { code: '9', name: 'Jammu & Kashmir' },
  { code: '10', name: 'Karnataka' },
  { code: '11', name: 'Kerala' },
  { code: '12', name: 'Kolkata' },
  { code: '13', name: 'Madhya Pradesh & Chhattisgarh' },
  { code: '14', name: 'Maharashtra & Goa' },
  { code: '15', name: 'Mumbai' },
  { code: '16', name: 'North East' },
  { code: '17', name: 'Odisha' },
  { code: '18', name: 'Punjab' },
  { code: '19', name: 'Rajasthan' },
  { code: '20', name: 'Tamil Nadu' },
  { code: '21', name: 'UP East' },
  { code: '22', name: 'UP West & Uttarakhand' },
  { code: '23', name: 'West Bengal' }
];

const OPERATORS_BY_SERVICE = {
  'Mobile Prepaid': [
    { code: 'RC', name: 'Reliance Jio', short: 'Jio', color: '#0A2885' },
    { code: 'A', name: 'Airtel', short: 'Airtel', color: '#E40000' },
    { code: 'V', name: 'Vodafone Idea (Vi)', short: 'Vi', color: '#EE2737' },
    { code: 'I', name: 'Idea', short: 'Idea', color: '#FFD100' },
    { code: 'BR', name: 'BSNL - STV', short: 'BSNL STV', color: '#0066B2' },
    { code: 'BT', name: 'BSNL - Topup', short: 'BSNL Topup', color: '#0066B2' }
  ],
  'Mobile Postpaid': [
    { code: 'AP', name: 'Airtel Postpaid', short: 'Airtel Postpaid', color: '#E40000' },
    { code: 'JP', name: 'Jio Postpaid', short: 'Jio Postpaid', color: '#0A2885' },
    { code: 'VP', name: 'Vi Postpaid', short: 'Vi Postpaid', color: '#EE2737' },
    { code: 'BP', name: 'BSNL Postpaid', short: 'BSNL Postpaid', color: '#0066B2' }
  ],
  'DTH': [
    { code: 'TS', name: 'Tata Play (Tata Sky)', short: 'Tata Play', color: '#D91A60' },
    { code: 'ATD', name: 'Airtel Digital TV', short: 'Airtel DTH', color: '#E40000' },
    { code: 'DT', name: 'Dish TV', short: 'Dish TV', color: '#FF6600' },
    { code: 'SD', name: 'Sun Direct', short: 'Sun Direct', color: '#F59E0B' },
    { code: 'VT', name: 'Videocon D2H', short: 'D2H', color: '#7C3AED' }
  ],
  'Electricity': [
    { code: 'TPD', name: 'Tata Power Delhi', short: 'Tata Power', color: '#1D4ED8' },
    { code: 'AEM', name: 'Adani Electricity Mumbai', short: 'Adani Elec', color: '#0284C7' },
    { code: 'BRP', name: 'BSES Rajdhani Power', short: 'BSES Rajdhani', color: '#DC2626' },
    { code: 'BYP', name: 'BSES Yamuna Power', short: 'BSES Yamuna', color: '#EA580C' },
    { code: 'MSE', name: 'MSEDCL Mahavitaran', short: 'MSEDCL', color: '#059669' },
    { code: 'BSC', name: 'BESCOM Bangalore', short: 'BESCOM', color: '#2563EB' },
    { code: 'TNE', name: 'TANGEDCO Tamil Nadu', short: 'TANGEDCO', color: '#0D9488' }
  ],
  'FASTag': [
    { code: 'FTI', name: 'ICICI Bank FASTag', short: 'ICICI FASTag', color: '#EA580C' },
    { code: 'FTH', name: 'HDFC Bank FASTag', short: 'HDFC FASTag', color: '#1D4ED8' },
    { code: 'FTP', name: 'Paytm Payments Bank FASTag', short: 'Paytm FASTag', color: '#0284C7' },
    { code: 'FTA', name: 'Axis Bank FASTag', short: 'Axis FASTag', color: '#9F1239' },
    { code: 'FTK', name: 'Kotak Mahindra FASTag', short: 'Kotak FASTag', color: '#DC2626' }
  ],
  'Gas': [
    { code: 'IGL', name: 'Indraprastha Gas (IGL)', short: 'IGL Gas', color: '#059669' },
    { code: 'MGL', name: 'Mahanagar Gas (MGL)', short: 'MGL Gas', color: '#0284C7' },
    { code: 'AGL', name: 'Adani Total Gas', short: 'Adani Gas', color: '#1D4ED8' },
    { code: 'HPG', name: 'HP Gas Cylinder', short: 'HP Gas', color: '#DC2626' },
    { code: 'BPG', name: 'Bharatgas Cylinder', short: 'Bharatgas', color: '#2563EB' },
    { code: 'ING', name: 'Indane Gas Cylinder', short: 'Indane Gas', color: '#EA580C' }
  ],
  'Broadband': [
    { code: 'JF', name: 'JioFiber Broadband', short: 'JioFiber', color: '#0A2885' },
    { code: 'AB', name: 'Airtel Xstream Fiber', short: 'Airtel Fiber', color: '#E40000' },
    { code: 'AC', name: 'ACT Fibernet', short: 'ACT Fibernet', color: '#DC2626' },
    { code: 'BB', name: 'BSNL Broadband', short: 'BSNL Fiber', color: '#0066B2' }
  ],
  'Credit Card': [
    { code: 'CCH', name: 'HDFC Bank Credit Card', short: 'HDFC Card', color: '#1D4ED8' },
    { code: 'CCI', name: 'ICICI Bank Credit Card', short: 'ICICI Card', color: '#EA580C' },
    { code: 'CCS', name: 'SBI Credit Card', short: 'SBI Card', color: '#0284C7' },
    { code: 'CCA', name: 'Axis Bank Credit Card', short: 'Axis Card', color: '#9F1239' }
  ]
};

// Prefix-based operator & circle auto-detection for Indian 10-digit mobile numbers
function lookupOperatorAndCircle(rawNumber) {
  const num = String(rawNumber || '').replace(/\D/g, '').slice(-10);
  if (num.length < 4) return null;

  const p2 = num.slice(0, 2);
  const p3 = num.slice(0, 3);
  const p4 = num.slice(0, 4);

  let op = { code: 'RC', name: 'Reliance Jio' };
  if (['9810', '9811', '9871', '9818', '9910', '9971', '9717', '9899', '9650', '9845', '9840', '9880', '9900', '9823', '9890', '9970', '8130', '8800'].includes(p4) || ['981', '991', '995', '984', '988', '971', '813'].includes(p3)) {
    op = { code: 'A', name: 'Airtel' };
  } else if (['9820', '9821', '9833', '9819', '9822', '9867', '9892', '9825', '9898', '9831', '9830', '9873', '9891', '9920', '9930'].includes(p4) || ['982', '983', '992', '993', '976'].includes(p3)) {
    op = { code: 'V', name: 'Vodafone Idea (Vi)' };
  } else if (['94'].includes(p2)) {
    op = { code: 'BR', name: 'BSNL - STV' };
  } else if (['62', '63', '70', '72', '73', '74', '75', '76', '77', '78', '79', '80', '81', '82', '83', '84', '85', '86', '87', '88', '89', '90', '91', '92', '93', '95', '96'].includes(p2)) {
    op = { code: 'RC', name: 'Reliance Jio' };
  }

  // Circle / State detection from series
  let circle = { code: '14', name: 'Maharashtra & Goa' };
  if (['9810', '9811', '9871', '9818', '9910', '9971', '9717', '9899', '9650', '9873', '9891', '8130', '8800'].includes(p4)) {
    circle = { code: '5', name: 'Delhi NCR' };
  } else if (['9820', '9821', '9833', '9819', '9867', '9892', '9920', '9930', '7013'].includes(p4)) {
    circle = p4 === '7013' ? { code: '1', name: 'Andhra Pradesh & Telangana' } : { code: '15', name: 'Mumbai' };
  } else if (['9845', '9880', '9900', '9980', '9740'].includes(p4)) {
    circle = { code: '10', name: 'Karnataka' };
  } else if (['9840', '9841', '9884', '9940', '9790'].includes(p4)) {
    circle = { code: '20', name: 'Tamil Nadu' };
  } else if (['9825', '9898', '9925', '9725', '9909'].includes(p4)) {
    circle = { code: '6', name: 'Gujarat' };
  } else if (['9830', '9831', '9836', '9903', '9748'].includes(p4)) {
    circle = { code: '12', name: 'Kolkata' };
  } else if (['9829', '9828', '9928', '9784', '9414'].includes(p4)) {
    circle = { code: '19', name: 'Rajasthan' };
  } else if (['9437', '9438', '9937', '9861', '7008'].includes(p4)) {
    circle = { code: '17', name: 'Odisha' };
  } else if (['9431', '9934', '9931', '9709', '8873'].includes(p4)) {
    circle = { code: '3', name: 'Bihar & Jharkhand' };
  } else if (['9415', '9450', '9935', '9839', '9793'].includes(p4)) {
    circle = { code: '21', name: 'UP East' };
  } else if (['9814', '9815', '9872', '9417', '9915'].includes(p4)) {
    circle = { code: '18', name: 'Punjab' };
  }

  return {
    number: num,
    operatorCode: op.code,
    operatorName: op.name,
    circleCode: circle.code,
    circleName: circle.name,
    plans: getPlansForOperator(op.code)
  };
}

function getPlansForOperator(operatorCode) {
  const code = String(operatorCode || 'RC').toUpperCase();
  if (code === 'A' || code === 'AP') {
    return [
      { amount: 299, category: 'Popular', validity: '28 Days', data: '1.5 GB/day', calls: 'Unlimited', desc: 'Unlimited 5G Data + Wynk Music + Free Hellotunes' },
      { amount: 349, category: 'Unlimited 5G', validity: '28 Days', data: '2 GB/day', calls: 'Unlimited', desc: 'Unlimited 5G Data + Airtel Xstream Play' },
      { amount: 579, category: 'Popular', validity: '56 Days', data: '1.5 GB/day', calls: 'Unlimited', desc: 'Unlimited Calls + 100 SMS/day + Apollo 24|7' },
      { amount: 859, category: 'Unlimited 5G', validity: '84 Days', data: '2 GB/day', calls: 'Unlimited', desc: 'Unlimited 5G Data + RewardsMini Subscription' },
      { amount: 3599, category: 'Unlimited 5G', validity: '365 Days', data: '2 GB/day', calls: 'Unlimited', desc: 'Annual Unlimited 5G Plan + 100 SMS/day' },
      { amount: 99, category: 'Data', validity: '2 Days', data: 'Unlimited', calls: 'No Voice', desc: 'Unlimited Data Pack (20GB FUP/day)' },
      { amount: 19, category: 'Data', validity: '1 Day', data: '1 GB', calls: 'No Voice', desc: '1-Day Instant Data Booster' },
      { amount: 199, category: 'Topup', validity: '28 Days', data: '2 GB Total', calls: 'Unlimited', desc: 'Budget Voice + 100 SMS/day' }
    ];
  }
  if (code === 'V' || code === 'I' || code === 'VP') {
    return [
      { amount: 299, category: 'Popular', validity: '28 Days', data: '1.5 GB/day', calls: 'Unlimited', desc: 'Binge All Night (12AM-6AM Unlimited) + Weekend Rollover' },
      { amount: 349, category: 'Unlimited 5G', validity: '28 Days', data: '2 GB/day', calls: 'Unlimited', desc: 'Hero Unlimited + Vi Movies & TV Access' },
      { amount: 579, category: 'Popular', validity: '56 Days', data: '1.5 GB/day', calls: 'Unlimited', desc: 'Weekend Data Rollover + Data Delights 2GB/mo' },
      { amount: 859, category: 'Unlimited 5G', validity: '84 Days', data: '1.5 GB/day', calls: 'Unlimited', desc: '84 Days Super Saver + Binge All Night' },
      { amount: 151, category: 'Data', validity: '30 Days', data: '4 GB', calls: 'No Voice', desc: 'Disney+ Hotstar Mobile 3 Months + 4GB Data' },
      { amount: 29, category: 'Data', validity: '2 Days', data: '2 GB', calls: 'No Voice', desc: 'SuperHour Data Booster' },
      { amount: 199, category: 'Topup', validity: '28 Days', data: '2 GB Total', calls: 'Unlimited', desc: 'Entry Voice & SMS Plan' }
    ];
  }
  if (code === 'BR' || code === 'BT' || code === 'BP') {
    return [
      { amount: 199, category: 'Popular', validity: '30 Days', data: '2 GB/day', calls: 'Unlimited', desc: 'Full 30 Days Unlimited Calls + 100 SMS/day' },
      { amount: 347, category: 'Popular', validity: '54 Days', data: '2 GB/day', calls: 'Unlimited', desc: 'Challenger Plan + Hardy Games' },
      { amount: 599, category: 'Unlimited 5G', validity: '84 Days', data: '3 GB/day', calls: 'Unlimited', desc: 'Work From Home 3GB/day + Unlimited Night Data' },
      { amount: 1999, category: 'Unlimited 5G', validity: '365 Days', data: '600 GB', calls: 'Unlimited', desc: 'Annual Value Plan + Zing Music' },
      { amount: 98, category: 'Data', validity: '22 Days', data: '2 GB/day', calls: 'No Voice', desc: 'Data Tsunami Pack' },
      { amount: 107, category: 'Topup', validity: '35 Days', data: '3 GB Total', calls: '200 Mins', desc: 'Validity Extension + 3GB Data' }
    ];
  }
  // Default: Reliance Jio (RC)
  return [
    { amount: 299, category: 'Popular', validity: '28 Days', data: '1.5 GB/day', calls: 'Unlimited', desc: 'JioTV, JioCinema & JioCloud Included' },
    { amount: 349, category: 'Unlimited 5G', validity: '28 Days', data: '2 GB/day', calls: 'Unlimited', desc: 'True Unlimited 5G Data + 100 SMS/day' },
    { amount: 666, category: 'Popular', validity: '70 Days', data: '1.5 GB/day', calls: 'Unlimited', desc: 'JioTV + JioCinema + 100 SMS/day' },
    { amount: 899, category: 'Unlimited 5G', validity: '90 Days', data: '2 GB/day', calls: 'Unlimited', desc: 'True Unlimited 5G + 20GB Extra Data Free' },
    { amount: 3599, category: 'Unlimited 5G', validity: '365 Days', data: '2.5 GB/day', calls: 'Unlimited', desc: 'Annual True 5G Plan + FanCode' },
    { amount: 69, category: 'Data', validity: '7 Days', data: '6 GB', calls: 'No Voice', desc: 'High-Speed 4G/5G Data Add-On' },
    { amount: 19, category: 'Data', validity: '1 Day', data: '1 GB', calls: 'No Voice', desc: '1-Day Data Booster' },
    { amount: 189, category: 'Topup', validity: '28 Days', data: '2 GB Total', calls: 'Unlimited', desc: 'Value Pack • 300 SMS + Jio Apps' }
  ];
}

function httpGetJson(fullUrl) {
  return new Promise((resolve, reject) => {
    const req = https.get(fullUrl, { timeout: 15000 }, (res) => {
      let body = '';
      res.on('data', c => body += c);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          resolve({ statusCode: res.statusCode, data: parsed, raw: body });
        } catch (e) {
          resolve({ statusCode: res.statusCode, data: null, raw: body });
        }
      });
    });
    req.on('timeout', () => req.destroy(new Error('A1Topup API timeout')));
    req.on('error', reject);
  });
}

function getBasePath(mode) {
  return mode === 'live' ? 'https://business.a1topup.com/recharge/' : 'https://business.a1topup.com/sandbox/';
}

async function executeRecharge({ token, mode = 'sandbox', operatorcode, number, amount, orderid, circlecode = '0', value1 = '' }) {
  if (!token) {
    // Local Sandbox Simulation matching A1Topup's exact last-digit behavior when token is not yet set
    const lastDigit = String(number || '').slice(-1);
    const txid = '9000' + Math.floor(100000 + Math.random() * 899999);
    if (lastDigit === '9') {
      return {
        simulated: true,
        txid,
        status: 'Failure',
        opid: 'Simulated Failure (Number ends in 9)',
        number: String(number),
        amount: String(amount),
        orderid
      };
    }
    if (lastDigit === '7' || lastDigit === '8') {
      return {
        simulated: true,
        txid,
        status: 'Pending',
        opid: 'Awaiting Operator Confirmation',
        number: String(number),
        amount: String(amount),
        orderid
      };
    }
    return {
      simulated: true,
      txid,
      status: 'Success',
      opid: 'A1SIM' + Math.floor(10000000 + Math.random() * 89999999),
      number: String(number),
      amount: String(amount),
      orderid,
      commission: (Number(amount) * 0.02).toFixed(2)
    };
  }

  const base = getBasePath(mode);
  const qs = new URLSearchParams({
    token,
    circlecode: String(circlecode || '0'),
    operatorcode: String(operatorcode),
    number: String(number),
    amount: String(amount),
    orderid: String(orderid),
    format: 'json',
    commission: '1'
  });
  if (value1) qs.set('value1', String(value1));

  const res = await httpGetJson(base + 'api?' + qs.toString());
  if (res.data && typeof res.data === 'object') {
    return res.data;
  }
  return {
    status: 'Failure',
    opid: res.raw || ('HTTP ' + res.statusCode),
    orderid,
    number: String(number),
    amount: String(amount)
  };
}

async function checkStatus({ token, mode = 'sandbox', orderid }) {
  if (!token) return { simulated: true, status: 'Success', orderid, opid: 'A1SIM_CONFIRMED' };
  const base = getBasePath(mode);
  const qs = new URLSearchParams({ token, orderid: String(orderid), format: 'json', commission: '1' });
  const res = await httpGetJson(base + 'status?' + qs.toString());
  return res.data || { status: 'Pending', raw: res.raw, orderid };
}

async function getBalance({ token, mode = 'sandbox' }) {
  if (!token) return { simulated: true, balance: mode === 'sandbox' ? '10000.00' : '0.00', message: 'Set A1Topup API token in Admin Settings' };
  const base = getBasePath(mode);
  const qs = new URLSearchParams({ token });
  const res = await httpGetJson(base + 'balance?' + qs.toString());
  return { balance: (res.raw || '').trim(), mode };
}

module.exports = {
  CIRCLES,
  OPERATORS_BY_SERVICE,
  lookupOperatorAndCircle,
  getPlansForOperator,
  executeRecharge,
  checkStatus,
  getBalance
};
