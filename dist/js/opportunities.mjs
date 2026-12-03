export const limits = Object.freeze({leads:[1,100000],neglect:[0,100],conversion:[0,100],ticket:[1,1000000]});
export const initial = Object.freeze({leads:600,neglect:15,conversion:10,ticket:1000});
export function calculate(input) {
  const values={};
  for(const [key,[min,max]] of Object.entries(limits)) {
    const value=input?.[key];
    if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max||(key==='leads'&&!Number.isInteger(value)))throw new RangeError('simulation_invalid');
    values[key]=value;
  }
  const neglected=values.leads*values.neglect/100;
  const sales=neglected*values.conversion/100;
  const monthly=sales*values.ticket;
  return {...values,followed:values.leads-neglected,neglected,sales,monthly,annual:monthly*12};
}
export function parseNumber(value) {
  if(typeof value!=='string')return NaN;
  const text=value.trim().replace(/^R\$\s*/,'').replace(/\s/g,'');
  if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(text))return NaN;
  return Number(text.replace(/\./g,'').replace(',','.'));
}

// Displayed annual amount always equals twelve displayed monthly amounts. CRM retains precision.
export function displaySimulation(result){const monthly=Math.round(result.monthly);return {...result,neglected:Math.round(result.neglected),monthly,annual:monthly*12};}
