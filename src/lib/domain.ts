import { z } from 'zod';
export const money = z.string().trim().regex(/^\d{1,7}([.,]\d{1,2})?$/, 'Vnesi pozitiven znesek, največ dve decimalki.').transform(v=>{
  const [whole, fraction=''] = v.replace(',','.').split('.');
  return Number(whole)*100+Number(fraction.padEnd(2,'0'));
}).refine(v=>v>0 && v<=999999999,'Znesek mora biti med 0,01 in 9.999.999,99 €.');
export const dateValue = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>{
  const d=new Date(v+'T00:00:00.000Z'); return !isNaN(d.getTime()) && d.toISOString().slice(0,10)===v && v>='1900-01-01' && v<='2200-12-31';
},'Neveljaven datum.').transform(v=>new Date(v+'T00:00:00.000Z'));
export const text = z.string().trim().min(1).max(120);
export const transactionSchema = z.object({title:text, amount:money, kind:z.enum(['INCOME','EXPENSE']),status:z.enum(['PAID','PENDING']),date:dateValue,categoryId:z.string().min(1),memberId:z.string().min(1,'Izberi družinskega člana.'),notes:z.string().max(3000).default('')});
export const categorySchema = z.object({name:text,kind:z.enum(['INCOME','EXPENSE']),color:z.string().regex(/^#[0-9a-fA-F]{6}$/),budget:z.string().default('0').transform(v=>/^0([.,]0{1,2})?$/.test(v)||v===''?0:money.parse(v)),parentId:z.string().nullable().default(null)});
const optionalCount=z.union([z.literal(''),z.null(),z.coerce.number().int().min(1).max(600)]).transform(v=>v===''?null:v).optional().transform(v=>v??null);
export const recurringSchema = z.object({title:text,amount:z.string().default(''),kind:z.enum(['INCOME','EXPENSE']),categoryId:z.string().min(1),frequency:z.enum(['MONTHLY','YEARLY','ONCE']),nextDue:dateValue,memberId:z.string().min(1,'Izberi družinskega člana.'),amountMode:z.enum(['FIXED','VARIABLE']).default('FIXED'),totalOccurrences:optionalCount,endDate:z.union([z.literal(''),z.null(),dateValue]).optional().transform(v=>v||null)}).transform((v,ctx)=>{
 const parsed=v.amountMode==='VARIABLE'&&(!v.amount||/^0([.,]0{1,2})?$/.test(v.amount))?{success:true as const,data:0}:money.safeParse(v.amount);
 if(!parsed.success){ctx.addIssue({code:'custom',message:'Vnesi veljaven pozitiven znesek. Pri spremenljivi predlogi lahko oceno pustiš prazno.',path:['amount']});return z.NEVER;}
 return {...v,amountCents:parsed.data,totalOccurrences:v.frequency==='ONCE'?1:v.totalOccurrences};
});
export const memberSchema=z.object({name:z.string().trim().min(1,'Vnesi ime člana.').max(80),color:z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#3d7c6b')});
export function recurrenceFinished(r:{frequency:string;completedOccurrences:number;totalOccurrences:number|null;endDate:Date|null;nextDue:Date}){
 return r.frequency==='ONCE'&&r.completedOccurrences>=1||r.totalOccurrences!==null&&r.completedOccurrences>=r.totalOccurrences||r.endDate!==null&&r.nextDue>r.endDate;
}
export function nextOccurrence(date:Date, frequency:string, anchorDay:number){
  const year=date.getUTCFullYear()+(frequency==='YEARLY'?1:0);
  const month=date.getUTCMonth()+(frequency==='MONTHLY'?1:0);
  const last=new Date(Date.UTC(year,month+1,0)).getUTCDate();
  return new Date(Date.UTC(year,month,Math.min(anchorDay,last)));
}
export function csvCell(value:unknown){
  let s=String(value??''); if(/^(?:[\s\u200B-\u200F\uFEFF]*[=+\-@＝＋－＠]|[\t\r\n])/.test(s)) s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
}
export function fileType(bytes:Buffer):string|null {
  if(bytes.subarray(0,5).toString()==='%PDF-')return 'application/pdf';
  if(bytes.length>=8&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'image/png';
  if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
  if(bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP')return 'image/webp';
  return null;
}
export function folderDescendants<T extends {id:string,parentId:string|null}>(rows:T[],id:string):Set<string>{
  const result=new Set([id]); let changed=true;
  while(changed){changed=false;for(const r of rows)if(r.parentId&&result.has(r.parentId)&&!result.has(r.id)){result.add(r.id);changed=true;}}
  return result;
}

export function safeFilename(raw:string,mime:string){
  const extension:Record<string,string>={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
  const stem=raw.normalize('NFC').split(/[\\/]/).pop()!.replace(/\.[^.]*$/,'')
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069<>:"|?*]/g,'').trim().replace(/^\.+|\.+$/g,'');
  return (Array.from(stem).slice(0,170).join('')||'dokument')+'.'+(extension[mime]||'bin');
}
export function completeUpload(bytes:Buffer,mime:string){
  if(mime==='application/pdf')return /^%PDF-\d\.\d/.test(bytes.subarray(0,8).toString())&&bytes.subarray(-2048).includes('%%EOF');
  if(mime==='image/png')return bytes.length>=45&&bytes.subarray(12,16).toString()==='IHDR'&&bytes.subarray(-8,-4).toString()==='IEND';
  if(mime==='image/jpeg')return bytes.length>10&&bytes.subarray(-2).equals(Buffer.from([255,217]));
  return mime==='image/webp'&&bytes.length>=20&&bytes.readUInt32LE(4)+8===bytes.length&&['VP8 ','VP8L','VP8X'].includes(bytes.subarray(12,16).toString());
}
