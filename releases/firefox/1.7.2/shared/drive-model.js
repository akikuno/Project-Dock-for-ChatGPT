// Pure operations on encrypted-vault data. Never include chat titles, URLs or name-based identities.
function dockDriveModel({check, same, fingerprint}) {
  const verified = k => /^p:g-p-[a-z0-9_-]+$/i.test(k);
  const folder = /^f-[a-zA-Z0-9-]+$/;
  const tag = /^[a-f0-9]{64}$/;
  const fail = () => { throw Error("invalid"); };
  const pair = (a,b) => a[0]-b[0] || (a[1]===b[1] ? 0 : a[1]>b[1] ? 1 : -1);
  async function snapshot(state, pins) {
    const out = Object.create(null);
    state.folders.forEach((f,i) => {
      const id = f.id;
      out['folder:'+id] = true;
      for (const field of ['name','parent','closed','starred','emoji','color'])
        if (f[field] !== undefined) out[field+':'+id] = f[field];
      out['position:'+id] = i;
    });
    for (const [key,id] of Object.entries(state.locations)) if (verified(key)) out['loc:'+key]=id;
    for (const [key,v] of Object.entries(state.projectAppearance||{})) if (verified(key)) out['look:'+key]=v;
    for (const field of ['stars','order'])
      state[field].filter(verified).forEach((key,i)=> {out[field+':'+key]=i;});
    if (pins) {
      for (const id of state.pendingPins||[]) out['pin:'+id]=true;
      for (const item of Object.values(state.pins).flat()) out['pin:'+await fingerprint(item)]=true;
    }
    return out;
  }
  function validate(k,v) {
    const i=k.indexOf(':'), field=k.slice(0,i), id=k.slice(i+1);
    if (i<1 || !Array.isArray(v) || v.length!==3 || !Number.isSafeInteger(v[0]) ||
        v[0]<1 || typeof v[1]!=='string' || !/^[a-f0-9-]{36}$/.test(v[1])) fail();
    const val=v[2];
    if (field==='pin') {
      if (!tag.test(id) || (val!==null && val!==true)) fail();
    } else if (['loc','look','stars','order'].includes(field)) {
      if (!verified(id)) fail();
      if (field==='loc' && val!==null && (typeof val!=='string'||!folder.test(val))) fail();
    } else if (!folder.test(id) || !['folder','name','parent','closed','emoji','color','starred','position'].includes(field)) fail();
    if (val!==null && ['position','stars','order'].includes(field) && (!Number.isSafeInteger(val)||val<0)) fail();
    if (field==='folder' && val!==null && val!==true) fail();
  }
  // Each replica writes its own file. A Lamport counter and stable writer ID break simultaneous ties.
  function union(...sources) {
    const result=Object.create(null);
    for (const source of sources) {
      if (!source || typeof source!=='object'||Array.isArray(source)) fail();
      for (const [k,v] of Object.entries(source)) {
        validate(k,v);
        if (!result[k] || pair(v,result[k])>0) result[k]=v;
        else if (!pair(v,result[k]) && !same(v,result[k])) fail();
      }
    }
    return result;
  }
  async function merge(state, config, remote, pins, joining=false) {
    const local=await snapshot(state,pins), before=config.base||{};
    const stored=union(config.records||{});
    const all=union(stored,remote);
    let n=0;
    for (const v of Object.values(stored)) n=Math.max(n,v[0]);
    // On first join, use remote values where both sides already have a setting.
    const edits={};
    // A tombstone must never silently discard an edit from the other device.
    const removedHere=new Set(),removedThere=new Set();
    for(const k of Object.keys(before))if(k.startsWith('folder:')){
      if(!local[k])removedHere.add(k.slice(7));
      if(all[k]?.[2]===null)removedThere.add(k.slice(7));
    }
    // Inserting or moving a sibling renumbers positions without editing this folder.
    const affected=(k,v,set)=>!k.startsWith('position:')&&set.has(k.slice(k.indexOf(':')+1)) ||
      (/^(loc|parent):/.test(k)&&set.has(v));
    for(const [k,v] of Object.entries(all)){
      if(!joining&&v[2]!==null&&!same(v,stored[k])&&affected(k,v[2],removedHere))
        throw Error('conflict');
    }
    for (const k of new Set([...Object.keys(before),...Object.keys(local)])) {
      if (k.startsWith('pin:') && !pins) continue;
      if (joining && (all[k] || (folder.test(k.split(':')[1]) && all['folder:'+k.split(':')[1]]))) continue;
      if (!same(local[k],before[k])) {
        const value=local[k]??null;
        if(k.startsWith('position:')&&removedThere.has(k.slice(9)))continue;
        if(!joining&&((value!==null&&affected(k,value,removedThere))||
           (!k.startsWith('position:')&&all[k]&&!same(all[k],stored[k])&&!same(value,all[k][2])&&
            (value===null||all[k][2]===null))))throw Error('conflict');
        edits[k]=[n+1,config.writer,value];
      }
    }
    const records=union(all,edits);
    const val=k=>records[k]?.[2];
    const keys=prefix=>Object.keys(records).filter(k=>k.startsWith(prefix+':')&&val(k)!==null).map(k=>k.slice(prefix.length+1));
    const ranked=(field,arr)=>arr.sort((a,b)=>val(field+':'+a)-val(field+':'+b)||(a<b?-1:1));
    const next=structuredClone(state);
    const known=new Map(next.folders.map(f=>[f.id,f]));
    next.folders=ranked('position',keys('folder')).map(id=>{
      const f={id};
      if (known.get(id)?.legacy) f.legacy=known.get(id).legacy;
      for (const field of ['name','parent','closed','starred','emoji','color']) {
        const x=val(field+':'+id);
        if(x!=null) f[field]=x;
      }
      return f;
    });
    const byId=new Map(next.folders.map(f=>[f.id,f]));
    for (const f of next.folders) {
      if (typeof f.parent!=='string') fail();
      if (!byId.has(f.parent)) f.parent='';
      const seen=new Set();
      for(let id=f.id;byId.has(id);id=byId.get(id).parent) {
        if (seen.has(id)) { f.parent=''; break; }
        seen.add(id);
      }
    }
    for (const [key,id] of Object.entries(next.locations)) if (verified(key)||!byId.has(id)) delete next.locations[key];
    for (const key of keys('loc')) if (byId.has(val('loc:'+key))) next.locations[key]=val('loc:'+key);
    const look=next.projectAppearance||{};
    for(const k of Object.keys(look)) if(verified(k)) delete look[k];
    for(const k of keys('look')) look[k]=val('look:'+k);
    if(Object.keys(look).length) next.projectAppearance=look;
    for(const field of ['stars','order']) {
      const list=ranked(field,keys(field));
      // Keep unresolved local entries in their existing slots.
      const combined=[];
      let i=0;
      for (const k of state[field]) {
        if (!verified(k)) combined.push(k);
        else if(i<list.length) combined.push(list[i++]);
      }
      next[field]=combined.concat(list.slice(i));
      if (!same(next[field],state[field])) next[field+'Time']=Math.max(Date.now(),(state[field+'Time']||0)+1);
    }
    if (pins) {
      const wanted=new Set(keys('pin'));
      for (const [key,items] of Object.entries(next.pins)) {
        const kept=[];
        for (const item of items) if(wanted.delete(await fingerprint(item))) kept.push(item);
        if (kept.length) next.pins[key]=kept;
        else delete next.pins[key];
      }
      next.pendingPins=Array.from(wanted).sort();
      if (!same(next.pins,state.pins)||!same(next.pendingPins,state.pendingPins)) next.pinsTime=Math.max(Date.now(),(state.pinsTime||0)+1);
    }
    check(next);
    const incoming=state.folders.filter(f=>!byId.has(f.id)).length;
    const outgoing=[...removedHere].filter(id=>all['folder:'+id]?.[2]===true).length;
    return {records,base:await snapshot(next,pins),next,changed:!same(records,all),incoming,outgoing};
  }
  function compact(records,writer,own,files,anchor){
    // Only reduce an existing replica on an already necessary write. The smallest
    // file ID always keeps a full copy. No cycles, no pruning of deletion records.
    if(!own||!anchor||own<=files[0].id)return {records};
    const kept=Object.create(null);
    let skipped=0;
    for(const [k,v] of Object.entries(records)){
      if(v[1]!==writer&&v[2]!==null&&same(anchor[k],v))skipped++;
      else kept[k]=v;
    }
    return skipped?{records:kept,depends:files[0].id}:{records};
  }
  return {union,merge,snapshot,compact};
}
