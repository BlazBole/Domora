export type FinanceEntry={memberId:string;amountCents:number;kind:string;status:string;categoryId:string};
export type FamilyPerson={id:string;name:string;color:string;archived:boolean};
export function memberSummary(members:FamilyPerson[],entries:FinanceEntry[]){
 const rows=members.map(m=>{const own=entries.filter(t=>t.memberId===m.id&&t.status==='PAID');const income=own.filter(t=>t.kind==='INCOME').reduce((s,t)=>s+t.amountCents,0);const expense=own.filter(t=>t.kind==='EXPENSE').reduce((s,t)=>s+t.amountCents,0);return {...m,income,expense,remaining:income-expense,burden:income>0?expense/income*100:null,sources:own.filter(t=>t.kind==='INCOME').reduce<Record<string,number>>((a,t)=>{a[t.categoryId]=(a[t.categoryId]||0)+t.amountCents;return a;},{})};});
 const totalIncome=rows.reduce((s,r)=>s+r.income,0),totalExpense=rows.reduce((s,r)=>s+r.expense,0);
 const weights=rows.map((r,i)=>{const product=BigInt(r.income)*BigInt(totalExpense);return {i,cents:totalIncome?Number(product/BigInt(totalIncome)):0,remainder:totalIncome?product%BigInt(totalIncome):0n};});
 let remaining=totalIncome?totalExpense-weights.reduce((s,r)=>s+r.cents,0):0;
 for(const r of [...weights].sort((a,b)=>a.remainder===b.remainder?a.i-b.i:a.remainder>b.remainder?-1:1)){if(remaining>0){weights[r.i].cents++;remaining--;}}
 return rows.map((r,i)=>({...r,incomeShare:totalIncome?r.income/totalIncome*100:null,expenseShare:totalExpense?r.expense/totalExpense*100:null,proportional:totalIncome?weights[i].cents:null}));
}
