import { db } from './db';
export async function seedHousehold(id:string){
  const categories=[['Dom','#3d7c6b'],['Hrana in gospodinjstvo','#c99c55'],['Prevoz','#638db4'],['Krediti in obveznosti','#9178ac'],['Zdravje in osebno','#c47f8c'],['Prosti čas in nakupi','#d28c61'],['Nepričakovano','#7b899b']];
  for(const [name,color] of categories)await db.category.create({data:{householdId:id,name,color}});
  for(const name of ['Plača','Drugi prihodki'])await db.category.create({data:{householdId:id,name,kind:'INCOME',color:'#3d7c6b'}});
  for(const name of ['Hiša','Računi','Garancije','Pogodbe','Drugo'])await db.folder.create({data:{householdId:id,name}});
}
