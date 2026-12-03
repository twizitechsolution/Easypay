// A1Topup Recharge & Bill Payment API Service (https://github.com/A1topup/a1topup-recharge-api)
// Official Base URL: https://business.a1topup.com/recharge
// Auth: username & pwd query params (plus optional Bearer token support)

const CIRCLES = [
  { code: '1', name: 'Punjab' },
  { code: '2', name: 'West Bengal' },
  { code: '3', name: 'Mumbai' },
  { code: '4', name: 'Maharashtra & Goa' },
  { code: '5', name: 'Delhi NCR' },
  { code: '6', name: 'Kolkata' },
  { code: '7', name: 'Chennai' },
  { code: '8', name: 'Tamil Nadu' },
  { code: '9', name: 'Karnataka' },
  { code: '10', name: 'UP East' },
  { code: '11', name: 'UP West' },
  { code: '12', name: 'Gujarat' },
  { code: '13', name: 'Andhra Pradesh & Telangana' },
  { code: '14', name: 'Kerala' },
  { code: '16', name: 'Madhya Pradesh & Chhattisgarh' },
  { code: '17', name: 'Bihar' },
  { code: '18', name: 'Rajasthan' },
  { code: '20', name: 'Haryana' },
  { code: '21', name: 'Himachal Pradesh' },
  { code: '22', name: 'Jharkhand' },
  { code: '23', name: 'Odisha' },
  { code: '24', name: 'Assam' },
  { code: '25', name: 'Jammu & Kashmir' },
  { code: '26', name: 'North East' },
  { code: '27', name: 'Chhattisgarh' }
];

const OPERATORS_BY_SERVICE = {
  'Mobile Prepaid': [
    { code: 'RC', name: 'Reliance Jio', short: 'Jio', color: '#0A2885' },
    { code: 'A', name: 'Airtel', short: 'Airtel', color: '#E40000' },
    { code: 'V', name: 'Vodafone Idea (Vi)', short: 'Vi', color: '#EE2737' },
    { code: 'I', name: 'Idea', short: 'Idea', color: '#D97706' },
    { code: 'BR', name: 'BSNL - STV', short: 'BSNL STV', color: '#0066B2' },
    { code: 'BT', name: 'BSNL - Topup', short: 'BSNL Topup', color: '#0284C7' }
  ],
  'Mobile Postpaid': [
    { code: 'JPP', name: 'Jio Postpaid', short: 'Jio Postpaid', color: '#0A2885' },
    { code: 'PAT', name: 'Airtel Postpaid', short: 'Airtel Postpaid', color: '#E40000' },
    { code: 'VP', name: 'Vodafone Postpaid', short: 'Vi Postpaid', color: '#EE2737' },
    { code: 'IP', name: 'Idea Postpaid', short: 'Idea Postpaid', color: '#D97706' },
    { code: 'BP', name: 'BSNL Postpaid', short: 'BSNL Postpaid', color: '#0066B2' }
  ],
  'DTH': [
    { code: 'TTV', name: 'Tata Play (Tata Sky)', short: 'Tata Play', color: '#E11D48' },
    { code: 'ATV', name: 'Airtel Digital TV', short: 'Airtel DTH', color: '#E40000' },
    { code: 'DTV', name: 'Dish TV', short: 'Dish TV', color: '#F97316' },
    { code: 'VTV', name: 'Videocon d2h', short: 'd2h', color: '#7C3AED' },
    { code: 'STV', name: 'Sun Direct', short: 'Sun Direct', color: '#EA580C' }
  ],
  'Electricity': [
    { code: 'MSEDC', name: 'MSEDC - Maharashtra', short: 'MSEDCL', color: '#F59E0B', value1Label: 'Billing Unit (4 digits)' },
    { code: 'RELI', name: 'Reliance Energy - Mumbai', short: 'Adani / Rel', color: '#0284C7', value1Label: 'Cycle Number' },
    { code: 'TPDDL', name: 'Tata Power - Delhi', short: 'Tata Power', color: '#0F766E' },
    { code: 'BSESR', name: 'BSES Rajdhani - Delhi', short: 'BSES Rajdhani', color: '#DC2626' },
    { code: 'BESCOM', name: 'BESCOM - Bangalore', short: 'BESCOM', color: '#1D4ED8' },
    { code: 'TNEB', name: 'TANGEDCO - Tamil Nadu', short: 'TNEB', color: '#059669' },
    { code: 'CESC', name: 'CESC - Kolkata', short: 'CESC', color: '#7C3AED' },
    { code: 'UPPCL', name: 'UPPCL - Uttar Pradesh', short: 'UPPCL', color: '#EA580C' }
  ],
  'FASTag': [
    { code: 'FTPAY', name: 'Paytm Payments Bank FASTag', short: 'Paytm FASTag', color: '#00BAF2' },
    { code: 'FTICI', name: 'ICICI Bank FASTag', short: 'ICICI FASTag', color: '#EA580C' },
    { code: 'FTHDF', name: 'HDFC Bank FASTag', short: 'HDFC FASTag', color: '#1D4ED8' },
    { code: 'FTSBI', name: 'SBI FASTag', short: 'SBI FASTag', color: '#0284C7' },
    { code: 'FTAXS', name: 'Axis Bank FASTag', short: 'Axis FASTag', color: '#9F1239' }
  ],
  'Gas': [
    { code: 'MGL', name: 'Mahanagar Gas Limited', short: 'Mahanagar Gas', color: '#059669', value1Label: 'Bill Group Number' },
    { code: 'IGL', name: 'Indraprastha Gas (IGL)', short: 'IGL Gas', color: '#16A34A' },
    { code: 'AGL', name: 'Adani Total Gas', short: 'Adani Gas', color: '#0284C7' },
    { code: 'GGL', name: 'Gujarat Gas Limited', short: 'Gujarat Gas', color: '#F59E0B' }
  ],
  'Broadband': [
    { code: 'ATLL', name: 'Airtel Landline / Broadband', short: 'Airtel Fixed', color: '#E40000', value1Label: 'STD Code (e.g. 011)' },
    { code: 'BSNLL', name: 'BSNL Landline / Broadband', short: 'BSNL Fixed', color: '#0066B2', value1Label: 'STD Code (e.g. 0674)' },
    { code: 'MTNLD', name: 'MTNL Delhi Landline', short: 'MTNL Delhi', color: '#16A34A', value1Label: 'CA Number' }
  ],
  'Insurance': [
    { code: 'LIC', name: 'Life Insurance Corporation (LIC)', short: 'LIC India', color: '#1E3A8A', value1Label: 'Date of Birth (DD-MM-YYYY)' },
    { code: 'ICICIPRU', name: 'ICICI Prudential Life', short: 'ICICI Pru', color: '#EA580C', value1Label: 'Date of Birth (DD-MM-YYYY)' },
    { code: 'HDFCLIFE', name: 'HDFC Life Insurance', short: 'HDFC Life', color: '#DC2626', value1Label: 'Date of Birth (DD-MM-YYYY)' },
    { code: 'SBILIFE', name: 'SBI Life Insurance', short: 'SBI Life', color: '#0284C7', value1Label: 'Date of Birth (DD-MM-YYYY)' }
  ]
};

// Comprehensive Indian DoT MSC 4-digit & 3-digit telecom series lookup
// Maps 10-digit Indian mobile numbers to Operator & Official A1Topup Circle Code
const PREFIX_4_CIRCLE = {
  // Andhra Pradesh & Telangana (13)
  '7013': '13', '7032': '13', '7036': '13', '7075': '13', '7093': '13', '7095': '13', '7207': '13', '7382': '13',
  '7386': '13', '7396': '13', '7416': '13', '7659': '13', '7660': '13', '7661': '13', '7702': '13', '7729': '13',
  '7730': '13', '7731': '13', '7780': '13', '7799': '13', '7842': '13', '7893': '13', '7981': '13', '7989': '13',
  '8008': '13', '8019': '13', '8074': '13', '8096': '13', '8106': '13', '8121': '13', '8125': '13', '8142': '13',
  '8143': '13', '8179': '13', '8184': '13', '8185': '13', '8186': '13', '8247': '13', '8309': '13', '8328': '13',
  '8331': '13', '8332': '13', '8333': '13', '8341': '13', '8367': '13', '8374': '13', '8464': '13', '8465': '13',
  '8466': '13', '8498': '13', '8499': '13', '8500': '13', '8501': '13', '8520': '13', '8522': '13', '8555': '13',
  '8639': '13', '8686': '13', '8688': '13', '8790': '13', '8801': '13', '8885': '13', '8886': '13', '8897': '13',
  '8919': '13', '8977': '13', '8978': '13', '8985': '13', '9000': '13', '9010': '13', '9014': '13', '9030': '13',
  '9032': '13', '9052': '13', '9059': '13', '9100': '13', '9110': '13', '9121': '13', '9133': '13', '9154': '13',
  '9160': '13', '9177': '13', '9182': '13', '9246': '13', '9247': '13', '9290': '13', '9346': '13', '9347': '13',
  '9390': '13', '9391': '13', '9392': '13', '9393': '13', '9394': '13', '9398': '13', '9440': '13', '9441': '13',
  '9490': '13', '9491': '13', '9492': '13', '9493': '13', '9494': '13', '9502': '13', '9505': '13', '9515': '13',
  '9533': '13', '9542': '13', '9550': '13', '9553': '13', '9573': '13', '9581': '13', '9603': '13', '9618': '13',
  '9640': '13', '9642': '13', '9652': '13', '9666': '13', '9676': '13', '9700': '13', '9701': '13', '9703': '13',
  '9704': '13', '9705': '13', '9848': '13', '9849': '13', '9866': '13', '9885': '13', '9908': '13', '9912': '13',
  '9948': '13', '9949': '13', '9951': '13', '9959': '13', '9963': '13', '9966': '13', '9985': '13', '9989': '13',
  // Delhi NCR (5)
  '9810': '5', '9811': '5', '9818': '5', '9868': '5', '9871': '5', '9873': '5', '9891': '5', '9899': '5',
  '9910': '5', '9911': '5', '9953': '5', '9958': '5', '9968': '5', '9971': '5', '9990': '5', '9999': '5',
  '9711': '5', '9716': '5', '9717': '5', '9718': '5', '9650': '5', '9654': '5', '9560': '5', '9582': '5',
  '8800': '5', '8802': '5', '8826': '5', '8860': '5', '8588': '5', '8527': '5', '8447': '5', '8130': '5',
  '7838': '5', '7042': '5', '7011': '5',
  // Mumbai (3)
  '9819': '3', '9820': '3', '9821': '3', '9833': '3', '9867': '3', '9869': '3', '9870': '3', '9892': '3',
  '9920': '3', '9930': '3', '9967': '3', '9969': '3', '9987': '3', '9769': '3', '9768': '3', '9757': '3',
  '9619': '3', '9320': '3', '9321': '3', '9322': '3', '9323': '3', '9324': '3', '9167': '3', '9004': '3',
  '8879': '3', '8655': '3', '8451': '3', '8108': '3', '7738': '3', '7045': '3',
  // Maharashtra & Goa (4)
  '9822': '4', '9823': '4', '9850': '4', '9860': '4', '9881': '4', '9890': '4', '9921': '4', '9922': '4',
  '9923': '4', '9960': '4', '9970': '4', '9975': '4', '9762': '4', '9763': '4', '9764': '4', '9765': '4',
  '9766': '4', '9767': '4', '9604': '4', '9623': '4', '9657': '4', '9665': '4', '9552': '4', '9420': '4',
  '9421': '4', '9422': '4', '9423': '4', '9011': '4', '9028': '4', '9049': '4', '8888': '4', '8600': '4',
  '8390': '4', '7709': '4', '7588': '4', '7020': '4',
  // Karnataka (9)
  '9844': '9', '9845': '9', '9880': '9', '9886': '9', '9900': '9', '9901': '9', '9902': '9', '9916': '9',
  '9945': '9', '9964': '9', '9972': '9', '9980': '9', '9986': '9', '9731': '9', '9739': '9', '9740': '9',
  '9741': '9', '9742': '9', '9611': '9', '9620': '9', '9632': '9', '9663': '9', '9686': '9', '9448': '9',
  '9449': '9', '9480': '9', '9481': '9', '9482': '9', '9483': '9', '8861': '9', '8762': '9', '8197': '9',
  '7760': '9', '7019': '9', '7022': '9',
  // Tamil Nadu (8) & Chennai (7)
  '9840': '7', '9841': '7', '9884': '7', '9940': '7', '9941': '7', '9962': '7', '9790': '8', '9791': '8',
  '9842': '8', '9843': '8', '9865': '8', '9894': '8', '9942': '8', '9943': '8', '9944': '8', '9952': '8',
  '9965': '8', '9976': '8', '9994': '8', '9442': '8', '9443': '8', '9444': '7', '9486': '8', '9487': '8',
  '9488': '8', '9489': '8', '9500': '8', '9566': '8', '9600': '8', '9629': '8', '9677': '8', '8056': '8',
  '8939': '7', '7358': '7', '7010': '8',
  // Gujarat (12)
  '9824': '12', '9825': '12', '9879': '12', '9898': '12', '9904': '12', '9909': '12', '9913': '12', '9924': '12',
  '9925': '12', '9974': '12', '9978': '12', '9979': '12', '9998': '12', '9723': '12', '9724': '12', '9725': '12',
  '9726': '12', '9727': '12', '9601': '12', '9624': '12', '9638': '12', '9687': '12', '9426': '12', '9427': '12',
  '9428': '12', '9429': '12', '9510': '12', '9537': '12', '9558': '12', '9574': '12', '9586': '12', '8141': '12',
  '7567': '12', '7043': '12', '7016': '12',
  // Kolkata (6) & West Bengal (2)
  '9830': '6', '9831': '6', '9836': '6', '9874': '6', '9883': '6', '9903': '6', '9748': '6', '9674': '6',
  '9163': '6', '9007': '6', '9051': '6', '8981': '6', '8017': '6', '7044': '6', '9800': '2', '9832': '2',
  '9932': '2', '9933': '2', '9732': '2', '9733': '2', '9734': '2', '9735': '2', '9609': '2', '9614': '2',
  '9434': '2', '9474': '2', '9475': '2', '9476': '2', '9547': '2', '9563': '2', '9564': '2', '7001': '2',
  // Rajasthan (18)
  '9828': '18', '9829': '18', '9887': '18', '9928': '18', '9929': '18', '9950': '18', '9982': '18', '9983': '18',
  '9782': '18', '9783': '18', '9784': '18', '9785': '18', '9799': '18', '9602': '18', '9610': '18', '9636': '18',
  '9649': '18', '9660': '18', '9672': '18', '9680': '18', '9694': '18', '9413': '18', '9414': '18', '9460': '18',
  '9461': '18', '9462': '18', '8890': '18', '7737': '18', '7014': '18',
  // Odisha (23)
  '9861': '23', '9853': '23', '9937': '23', '9938': '23', '9776': '23', '9777': '23', '9778': '23', '9658': '23',
  '9668': '23', '9692': '23', '9437': '23', '9438': '23', '9439': '23', '9556': '23', '9583': '23', '9040': '23',
  '9090': '23', '8895': '23', '8763': '23', '8249': '23', '8093': '23', '7978': '23', '7894': '23', '7750': '23',
  '7681': '23', '7682': '23', '7683': '23', '7684': '23', '7008': '23', '7064': '23', '7077': '23',
  // Punjab (1)
  '9814': '1', '9815': '1', '9855': '1', '9872': '1', '9876': '1', '9878': '1', '9888': '1', '9914': '1',
  '9915': '1', '9988': '1', '9779': '1', '9780': '1', '9781': '1', '9646': '1', '9653': '1', '9501': '1',
  '9592': '1', '9417': '1', '9463': '1', '9464': '1', '9465': '1', '9478': '1', '8872': '1', '7837': '1',
  '7009': '1',
  // Bihar (17) & Jharkhand (22)
  '9931': '17', '9934': '17', '9939': '17', '9955': '17', '9973': '17', '9708': '17', '9709': '17', '9771': '17',
  '9608': '17', '9631': '17', '9661': '17', '9693': '17', '9504': '17', '9507': '17', '9523': '17', '9525': '17',
  '9534': '17', '9546': '17', '9570': '17', '9572': '17', '9576': '17', '9430': '17', '9431': '17', '9470': '17',
  '9471': '17', '9472': '17', '9473': '17', '8873': '17', '8544': '17', '7903': '22', '7004': '22', '7033': '17',
  '7050': '17', '7070': '17', '7091': '17',
  // UP East (10) & UP West (11)
  '9838': '10', '9839': '10', '9889': '10', '9918': '10', '9919': '10', '9935': '10', '9936': '10', '9956': '10',
  '9984': '10', '9792': '10', '9793': '10', '9794': '10', '9795': '10', '9616': '10', '9621': '10', '9628': '10',
  '9648': '10', '9651': '10', '9670': '10', '9695': '10', '9696': '10', '9554': '10', '9559': '10', '9565': '10',
  '9580': '10', '9598': '10', '9415': '10', '9450': '10', '9451': '10', '9452': '10', '9453': '10', '9454': '10',
  '9455': '10', '7007': '10', '9837': '11', '9897': '11', '9917': '11', '9927': '11', '9997': '11', '9719': '11',
  '9720': '11', '9756': '11', '9758': '11', '9759': '11', '9760': '11', '9761': '11', '9634': '11', '9639': '11',
  '9675': '11', '9690': '11', '9536': '11', '9557': '11', '9568': '11', '9410': '11', '9411': '11', '9412': '11',
  '9456': '11', '9457': '11', '9458': '11', '7017': '11',
  // Kerala (14)
  '9846': '14', '9847': '14', '9895': '14', '9946': '14', '9947': '14', '9961': '14', '9995': '14', '9744': '14',
  '9745': '14', '9746': '14', '9747': '14', '9605': '14', '9633': '14', '9645': '14', '9656': '14', '9526': '14',
  '9539': '14', '9544': '14', '9562': '14', '9567': '14', '9446': '14', '9447': '14', '9495': '14', '9496': '14',
  '9497': '14', '8891': '14', '8547': '14', '8086': '14', '7012': '14', '7025': '14', '7034': '14',
  // Madhya Pradesh (16)
  '9826': '16', '9827': '16', '9893': '16', '9926': '16', '9977': '16', '9981': '16', '9993': '16', '9752': '16',
  '9753': '16', '9754': '16', '9755': '16', '9770': '16', '9617': '16', '9630': '16', '9644': '16', '9669': '16',
  '9685': '16', '9691': '16', '9575': '16', '9584': '16', '9589': '16', '9406': '16', '9407': '16', '9424': '16',
  '9425': '16', '9479': '16', '8889': '16', '7869': '16', '7000': '16', '7049': '16', '7067': '16', '7089': '16',
  // Haryana (20)
  '9812': '20', '9813': '20', '9896': '20', '9991': '20', '9992': '20', '9996': '20', '9728': '20', '9729': '20',
  '9671': '20', '9416': '20', '9466': '20', '9467': '20', '9468': '20', '8901': '20', '7015': '20', '7027': '20',
  // Himachal (21), J&K (25), Assam (24), North East (26)
  '9816': '21', '9817': '21', '9805': '21', '9882': '21', '9418': '21', '9459': '21', '7018': '21',
  '9419': '25', '9906': '25', '9796': '25', '9797': '25', '9622': '25', '7006': '25',
  '9864': '24', '9854': '24', '9954': '24', '9957': '24', '9435': '24', '9401': '24', '7002': '24',
  '9436': '26', '9862': '26', '9863': '26', '9612': '26', '9615': '26', '7005': '26'
};

const PREFIX_4_OPERATOR = {
  // Jio 4G/5G series
  '7000': 'RC', '7001': 'RC', '7002': 'RC', '7004': 'RC', '7005': 'RC', '7006': 'RC', '7007': 'RC', '7008': 'RC',
  '7009': 'RC', '7010': 'RC', '7011': 'RC', '7012': 'RC', '7013': 'RC', '7014': 'RC', '7015': 'RC', '7016': 'RC',
  '7017': 'RC', '7018': 'RC', '7019': 'RC', '7020': 'RC', '7022': 'RC', '7025': 'RC', '7027': 'RC', '7032': 'RC',
  '7033': 'RC', '7034': 'RC', '7042': 'RC', '7043': 'RC', '7044': 'RC', '7045': 'RC', '7978': 'RC', '7981': 'RC',
  '7989': 'RC', '8985': 'RC', '9390': 'RC', '9391': 'RC', '9392': 'RC',
  // Airtel series
  '9810': 'A', '9811': 'A', '9818': 'A', '9871': 'A', '9910': 'A', '9958': 'A', '9971': 'A', '9717': 'A',
  '9650': 'A', '9560': 'A', '8800': 'A', '8130': 'A', '9845': 'A', '9880': 'A', '9900': 'A', '9945': 'A',
  '9840': 'A', '9884': 'A', '9940': 'A', '9823': 'A', '9890': 'A', '9970': 'A', '9829': 'A', '9928': 'A',
  '9876': 'A', '9815': 'A', '9915': 'A', '9831': 'A', '9830': 'A', '9849': 'A', '9949': 'A', '9989': 'A',
  '9848': 'A', '9866': 'A', '9701': 'A', '9704': 'A', '9618': 'A', '9652': 'A', '9505': 'A', '9000': 'A',
  '9861': 'A', '9937': 'A', '9938': 'A', '9824': 'A', '9898': 'A', '9826': 'A', '9926': 'A', '9993': 'A',
  // Vi (Vodafone Idea) series
  '9820': 'V', '9821': 'V', '9833': 'V', '9819': 'V', '9867': 'V', '9892': 'V', '9920': 'V', '9930': 'V',
  '9822': 'V', '9850': 'V', '9881': 'V', '9922': 'V', '9923': 'V', '9825': 'V', '9898': 'V', '9925': 'V',
  '9873': 'V', '9891': 'V', '9911': 'V', '9999': 'V', '9814': 'V', '9888': 'V', '9836': 'V', '9874': 'V',
  '9846': 'V', '9946': 'V', '9827': 'V', '9828': 'V', '9885': 'V', '9908': 'V', '9966': 'V', '9985': 'V',
  '9841': 'V', '9842': 'V', '9843': 'V', '9886': 'V', '9986': 'V', '9916': 'V',
  // BSNL series
  '9440': 'BR', '9441': 'BR', '9490': 'BR', '9491': 'BR', '9492': 'BR', '9493': 'BR', '9494': 'BR',
  '9437': 'BR', '9438': 'BR', '9439': 'BR', '9448': 'BR', '9449': 'BR', '9480': 'BR', '9481': 'BR',
  '9415': 'BR', '9450': 'BR', '9451': 'BR', '9452': 'BR', '9414': 'BR', '9413': 'BR', '9417': 'BR',
  '9422': 'BR', '9423': 'BR', '9425': 'BR', '9426': 'BR', '9427': 'BR', '9431': 'BR', '9434': 'BR',
  '9442': 'BR', '9443': 'BR', '9444': 'BR', '9446': 'BR', '9447': 'BR', '9416': 'BR', '9418': 'BR',
  '9419': 'BR', '9435': 'BR', '9436': 'BR', '9401': 'BR', '8985': 'BR'
};

const OP_NAMES = {
  RC: 'Reliance Jio',
  A: 'Airtel',
  V: 'Vodafone Idea (Vi)',
  I: 'Idea',
  BR: 'BSNL - STV',
  BT: 'BSNL - Topup'
};

function lookupOperatorAndCircle(rawNumber) {
  const num = String(rawNumber || '').replace(/\D/g, '').slice(-10);
  if (num.length < 4) return null;

  const p2 = num.slice(0, 2);
  const p3 = num.slice(0, 3);
  const p4 = num.slice(0, 4);

  // 1. Determine Operator Code
  let opCode = PREFIX_4_OPERATOR[p4];
  if (!opCode) {
    if (p2 === '94') opCode = 'BR';
    else if (['60', '62', '63', '70', '72', '73', '74', '75', '76', '77', '78', '79', '80', '81', '82', '83', '84', '85', '86', '87', '88', '89'].includes(p2)) opCode = 'RC';
    else if (['98', '99', '97', '96', '95'].includes(p2) && ['0', '1', '4', '7'].includes(p3[2])) opCode = 'A';
    else if (['98', '99', '97', '96'].includes(p2) && ['2', '3', '8', '9'].includes(p3[2])) opCode = 'V';
    else opCode = 'RC';
  }

  // 2. Determine Circle Code
  let cirCode = PREFIX_4_CIRCLE[p4];
  if (!cirCode) {
    const fallbackByP2 = {
      '60': '5', '62': '17', '63': '12', '70': '13', '72': '4', '73': '10', '74': '9', '75': '16',
      '76': '23', '77': '4', '78': '10', '79': '23', '80': '9', '81': '5', '82': '23', '83': '13',
      '84': '5', '85': '5', '86': '13', '87': '4', '88': '5', '89': '8', '90': '13', '91': '13',
      '92': '4', '93': '13', '94': '4', '95': '10', '96': '13', '97': '4', '98': '5', '99': '5'
    };
    cirCode = fallbackByP2[p2] || '4';
  }

  const circleObj = CIRCLES.find(c => c.code === cirCode) || CIRCLES[3];
  return {
    number: num,
    operatorCode: opCode,
    operatorName: OP_NAMES[opCode] || 'Reliance Jio',
    circleCode: circleObj.code,
    circleName: circleObj.name,
    plans: getPlansForOperator(opCode)
  };
}

function getPlansForOperator(operatorCode) {
  const code = String(operatorCode || 'RC').toUpperCase();
  if (code === 'A' || code === 'PAT') {
    return [
      { amount: 299, category: 'Popular', validity: '28 Days', data: '1.5 GB/day', calls: 'Unlimited', desc: 'Unlimited 5G Data + Wynk Music + Free Hellotunes' },
      { amount: 349, category: 'Unlimited 5G', validity: '28 Days', data: '2 GB/day', calls: 'Unlimited', desc: 'Unlimited 5G Data + Airtel Xstream Play' },
      { amount: 579, category: 'Popular', validity: '56 Days', data: '1.5 GB/day', calls: 'Unlimited', desc: 'Unlimited Calls + 100 SMS/day + Apollo 24|7' },
      { amount: 859, category: 'Unlimited 5G', validity: '84 Days', data: '2 GB/day', calls: 'Unlimited', desc: 'Unlimited 5G Data + RewardsMini Subscription' },
      { amount: 979, category: 'Unlimited 5G', validity: '84 Days', data: '2 GB/day', calls: 'Unlimited', desc: 'Airtel Xstream Play (22+ OTTs) + Unlimited 5G' },
      { amount: 1798, category: 'Unlimited 5G', validity: '84 Days', data: '3 GB/day', calls: 'Unlimited', desc: 'Netflix Basic + Unlimited 5G + Apollo 24|7' },
      { amount: 77, category: 'Data', validity: '7 Days', data: '5 GB', calls: 'No Voice', desc: 'Data Pack • Existing Plan Validity' },
      { amount: 19, category: 'Data', validity: '1 Day', data: '1 GB', calls: 'No Voice', desc: '1-Day Instant Data Booster' }
    ];
  }
  if (code === 'V' || code === 'I' || code === 'VP' || code === 'IP') {
    return [
      { amount: 299, category: 'Popular', validity: '28 Days', data: '1 GB/day', calls: 'Unlimited', desc: 'Vi Binge All Night + Weekend Data Rollover' },
      { amount: 349, category: 'Popular', validity: '28 Days', data: '1.5 GB/day', calls: 'Unlimited', desc: 'Binge All Night 12AM-6AM + Data Delights' },
      { amount: 579, category: 'Popular', validity: '56 Days', data: '1.5 GB/day', calls: 'Unlimited', desc: 'Unlimited Calls + Vi Movies & TV Access' },
      { amount: 859, category: 'Popular', validity: '84 Days', data: '1.5 GB/day', calls: 'Unlimited', desc: 'Hero Unlimited + Weekend Data Rollover' },
      { amount: 49, category: 'Data', validity: '1 Day', data: '6 GB', calls: 'No Voice', desc: 'SuperHour Data Pack' },
      { amount: 99, category: 'Topup', validity: '15 Days', data: '200 MB', calls: '₹99 Talktime', desc: 'Combo Talktime & Data' }
    ];
  }
  if (code === 'BR' || code === 'BT' || code === 'BP') {
    return [
      { amount: 107, category: 'Popular', validity: '35 Days', data: '3 GB', calls: '200 Mins', desc: 'BSNL Budget Voice + Data Plan' },
      { amount: 199, category: 'Popular', validity: '30 Days', data: '2 GB/day', calls: 'Unlimited', desc: 'Unlimited Calls + 100 SMS/day' },
      { amount: 397, category: 'Popular', validity: '150 Days', data: '2 GB/day (30d)', calls: 'Unlimited (30d)', desc: 'Long Validity SIM Active Plan' },
      { amount: 599, category: 'Popular', validity: '84 Days', data: '3 GB/day', calls: 'Unlimited', desc: 'Work From Home Heavy Data Pack' },
      { amount: 100, category: 'Topup', validity: 'NA', data: 'NA', calls: '₹81.75 Talktime', desc: 'Standard Topup Recharge' }
    ];
  }
  return [
    { amount: 299, category: 'Popular', validity: '28 Days', data: '1.5 GB/day', calls: 'Unlimited', desc: 'Unlimited • JioTV, JioCinema & JioCloud Included' },
    { amount: 349, category: 'Unlimited 5G', validity: '28 Days', data: '2 GB/day', calls: 'Unlimited', desc: 'Unlimited • True Unlimited 5G Data + 100 SMS/day' },
    { amount: 666, category: 'Popular', validity: '70 Days', data: '1.5 GB/day', calls: 'Unlimited', desc: 'Unlimited • JioTV + JioCinema + 100 SMS/day' },
    { amount: 899, category: 'Unlimited 5G', validity: '90 Days', data: '2 GB/day', calls: 'Unlimited', desc: 'Unlimited • True Unlimited 5G + 20GB Extra Data Free' },
    { amount: 3599, category: 'Unlimited 5G', validity: '365 Days', data: '2.5 GB/day', calls: 'Unlimited', desc: 'Unlimited • Annual True 5G Plan + FanCode' },
    { amount: 69, category: 'Data', validity: '7 Days', data: '6 GB', calls: 'No Voice', desc: 'Cricket / High-Speed Data Booster Pack' },
    { amount: 19, category: 'Data', validity: '1 Day', data: '1 GB', calls: 'No Voice', desc: 'Instant 1-Day Data Booster' },
    { amount: 100, category: 'Topup', validity: 'NA', data: 'NA', calls: '₹81.75 Talktime', desc: 'Standard Topup Balance' }
  ];
}

function getBaseUrl(mode) {
  return mode === 'sandbox'
    ? 'https://business.a1topup.com/sandbox'
    : 'https://business.a1topup.com/recharge';
}

function buildAuthParams({ username, pwd, token }) {
  const p = {};
  if (username) p.username = username;
  if (pwd) p.pwd = pwd;
  if (token) p.token = token;
  return p;
}

async function executeRecharge({ username, pwd, token, mode, operatorcode, number, amount, orderid, circlecode, value1 }) {
  const hasUserAuth = Boolean(username && pwd);
  const hasTokenAuth = Boolean(token);

  if (!hasUserAuth && !hasTokenAuth) {
    const lastDigit = String(number).trim().slice(-1);
    let simStatus = 'Success';
    let opid = 'A1SIM' + Date.now().toString().slice(-8);
    if (['7', '8'].includes(lastDigit)) {
      simStatus = 'Pending';
      opid = 'A1SIM_PENDING';
    } else if (lastDigit === '9') {
      simStatus = 'Failure';
      opid = 'Simulated Failure (number ends with 9)';
    }
    return {
      simulated: true,
      txid: 'SIM_' + orderid,
      status: simStatus,
      opid,
      number: String(number),
      amount: String(amount),
      orderid
    };
  }

  const base = getBaseUrl(mode || 'live');
  const params = new URLSearchParams({
    ...buildAuthParams({ username, pwd, token }),
    operatorcode: String(operatorcode || 'RC'),
    number: String(number),
    amount: String(amount),
    orderid: String(orderid),
    format: 'json'
  });
  if (circlecode && String(circlecode) !== '0') params.set('circlecode', String(circlecode));
  if (value1) params.set('value1', String(value1));

  const headers = { 'Accept': 'application/json' };
  if (hasTokenAuth) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 55000);
  try {
    const res = await fetch(`${base}/api?${params.toString()}`, {
      method: 'GET',
      headers,
      signal: controller.signal
    });
    const text = await res.text();
    try {
      const json = JSON.parse(text);
      if (!json.status && json.message) {
        return { status: 'Failure', opid: json.message, orderid, raw: json };
      }
      return json;
    } catch {
      if (text.includes('Success') || text.includes('Pending') || text.includes('Failure')) {
        const parts = text.split(',');
        return {
          txid: parts[0] || '',
          status: parts[1] || 'Pending',
          opid: parts[2] || text,
          number: parts[3] || String(number),
          amount: parts[4] || String(amount),
          orderid: parts[5] || orderid
        };
      }
      return { status: 'Failure', opid: text.slice(0, 200) || 'Invalid gateway response', orderid };
    }
  } catch (err) {
    if (err.name === 'AbortError') {
      return { status: 'Pending', opid: 'Gateway Timeout (Pending Callback)', orderid };
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function checkStatus({ username, pwd, token, mode, orderid }) {
  if (!username && !token) {
    return { simulated: true, status: 'Success', orderid, opid: 'A1SIM_CONFIRMED' };
  }
  const base = getBaseUrl(mode || 'live');
  const params = new URLSearchParams({
    ...buildAuthParams({ username, pwd, token }),
    orderid: String(orderid),
    format: 'json'
  });
  const headers = { 'Accept': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${base}/status?${params.toString()}`, { headers });
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { status: 'Pending', raw: text, orderid }; }
}

async function getBalance({ username, pwd, token, mode }) {
  if (!username && !token) {
    return { simulated: true, balance: '10000.00', message: 'Set A1Topup Username & Password in Admin Settings' };
  }
  const base = getBaseUrl(mode || 'live');
  const params = new URLSearchParams(buildAuthParams({ username, pwd, token }));
  const headers = { 'Accept': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (token && !username) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${base}/balance?${params.toString()}`, { headers });
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { balance: '0.00', raw: text }; }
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
