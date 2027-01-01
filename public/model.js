export const defaults={targets:true,saved:false,min:'',max:'',beds:'',baths:'',sqft:'',radius:'',type:'',district:'',sort:'miles'}
export function select(rows,f,stars){
 const filtered=rows.filter(r=>f.saved?stars.has(r.id):!r.missing&&(!f.targets||r.target)&&
  (!f.type||r.type===f.type)&&(!f.district||r.district===f.district)&&
  [['min','rent',1],['max','rent',-1],['beds','beds',1],['baths','baths',1],['sqft','sqft',1],['radius','miles',-1]]
   .every(([k,field,dir])=>!f[k]||(Number.isFinite(r[field])&&dir*(r[field]-Number(f[k]))>=-5e-13)))
 const field=f.sort,dir=['listed','beds','sqft'].includes(field)?-1:1
 const val=r=>field==='listed'?Date.parse(r.listed):r[field]
 return filtered.sort((a,b)=>{
  const x=val(a),y=val(b)
  return Number.isFinite(x)&&Number.isFinite(y)?dir*(x-y):Number(Number.isFinite(y))-Number(Number.isFinite(x))
 })
}
