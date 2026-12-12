var Ts=[4,4,0,0],Cs=[0,0,4,4],Ot=r=>r!==null&&typeof r=="object"&&!Array.isArray(r),Fs=r=>{let e=Ot(r)?r.value:r;return Array.isArray(e)?e[1]:e},De=(r,e)=>{let t=Ot(r)?{...r}:{value:r};return{...t,itemStyle:{...t.itemStyle,...e}}},fe=r=>{let e=Math.max(...r.map(({data:s})=>s.length),0),t=r.map(({data:s})=>[...s]);for(let s of Rs(r))for(let o=0;o<e;o++)Is(t,o,s);return r.map((s,o)=>({...s,data:t[o]}))},Rs=r=>{let e=new Map;return r.forEach((t,s)=>{let o=t.stack??Symbol(s),n=e.get(o);n?n.push(s):e.set(o,[s])}),[...e.values()]},Is=(r,e,t)=>{let s=!1,o=!1;for(let n=t.length-1;n>=0;n--){let a=t[n],l=r[a][e];if(l===void 0)continue;let i=Fs(l);i?i>0&&!s?(r[a][e]=De(l,{borderRadius:Ts}),s=!0):i<0&&!o&&(r[a][e]=De(l,{borderRadius:Cs}),o=!0):r[a][e]=De(l,{borderWidth:0})}};var Tt="_energy",Ne="energy_";var Ds=(r,e)=>{let t=r||(e?`${Ne}${e}`:"");return t?t.startsWith(Ne)?`_${t}`:`_${Ne}${t}`:Tt},Ns=(r,e)=>typeof r=="string"&&r.startsWith(Tt)&&e!==null&&typeof e=="object"&&typeof e.subscribe=="function"&&"start"in e,Ls=(r=new Date)=>{let e=new Date(r);return e.setDate(e.getDate()-30),e.setHours(0,0,0,0),{start:e,end:r,fallback:!0}},Ms=r=>{let e=r?.connection;if(!e)return{};let t={};for(let s of Object.keys(e)){let o;try{o=e[s]}catch{continue}Ns(s,o)&&(t[s]=o)}return t},Hs=(r,e)=>{let t=Ms(r),s=Ds(e,r?.panelUrl);if(t[s])return t[s];let[o]=Object.values(t);return o??null},Gs=r=>r?.startCompare&&r?.endCompare?{compare:{start:r.startCompare,end:r.endCompare,mode:r.compareMode}}:{},Ct=(r,e,t)=>{let s=null,o=null,n=0,a=r,l=c=>{if(s)return!0;let d=Hs(c,e);if(!d)return!1;let p=m=>t({start:d.start,end:d.end,fallback:!1,...Gs(m)});return s=d.subscribe(p),p(),!0},i=()=>{o=setTimeout(()=>{o=null,n+=1,!l(a)&&n<40&&i()},250)};return t(Ls()),l(r)||i(),{retry:c=>(c&&(a=c),l(a)),unsubscribe:()=>{o&&clearTimeout(o),o=null;try{typeof s=="function"&&s()}catch{}s=null}}};var ge="sensor.home_energy_advisor_devices",Ps="home_energy_advisor",ye=r=>{if(r?.states?.[ge])return ge;let e=r?.entities;if(!e)return ge;for(let[t,s]of Object.entries(e))if(s?.platform===Ps&&Array.isArray(r?.states?.[t]?.attributes?.devices))return t;return ge},w=(r,e=void 0)=>{let t=r?.states?.[e??ye(r)]?.attributes?.devices;return Array.isArray(t)?t.filter(s=>s?.key).map(It):[]},H=(r,e=void 0)=>{let t=r?.states?.[e??ye(r)]?.attributes?.whole_home;return t?.key?It(t):null},Ft=(r,e=void 0)=>{let t=r?.states?.[e??ye(r)]?.attributes?.settled_until;if(typeof t!="string")return null;let s=new Date(t);return Number.isNaN(s.getTime())?null:s},Rt=(r,e=void 0)=>{let t=r?.states?.[e??ye(r)]?.attributes?.labels;return t&&typeof t=="object"?t:{}},It=r=>({key:r.key,name:r.name||r.key,deviceId:r.device_id??null,untracked:!!r.untracked,statistics:r.statistics??{},areaId:r.area_id??null,areaName:r.area_name??null,floorId:r.floor_id??null,floorName:r.floor_name??null,upstream:r.upstream??null,gross:!!r.gross,labels:Array.isArray(r.labels)?r.labels:[]});var Dt=Object.freeze({kind:"all",id:null}),js={area:"areaId",floor:"floorId"},Le=new Map,Me=r=>(Le.has(r)||Le.set(r,{filter:Dt,listeners:new Set}),Le.get(r)),ae=r=>Me(r).filter,be=(r,e)=>{let{listeners:t}=Me(r);return t.add(e),()=>t.delete(e)},Nt=(r,e)=>{let t=Me(r),s={kind:e?.kind??"all",id:e?.id??null};if(!(s.kind===t.filter.kind&&s.id===t.filter.id)){t.filter=s;for(let o of t.listeners)try{o(s)}catch(n){console.warn("home-energy-advisor: a card could not follow the filter",n)}}},Lt=(r,e)=>{let{kind:t,id:s}=e??Dt;if(t==="all")return!0;if(t==="device")return r.key===s;if(r.untracked)return!1;if(t==="label")return(r.labels??[]).includes(s);let o=js[t];return o?(r[o]??null)===s:!0};var Mt={day:"numeric",month:"short",year:"numeric"},K=r=>({language:r?.locale?.language||void 0,currency:r?.config?.currency||void 0,timeFormat:r?.locale?.time_format||void 0,timeZone:r?.locale?.time_zone==="server"?r?.config?.time_zone:void 0}),Bs=({timeFormat:r,language:e})=>{if(r==="language"||r==="system"||!r){let t=r==="system"?void 0:e;return new Date("January 1, 2023 22:00:00").toLocaleString(t).includes("10")}return r==="12"},ie=(r,e)=>new Intl.DateTimeFormat(e.language,{hour:"numeric",minute:"2-digit",hourCycle:Bs(e)?"h12":"h23",timeZone:e.timeZone}).format(r),ve=(r,e)=>new Intl.DateTimeFormat(e.language,{...Mt,timeZone:e.timeZone}).format(r),we=(r,e)=>`${ve(r,e)}, ${ie(r,e)}`,Ws=(r,e)=>new Intl.DateTimeFormat(e.language,{weekday:"short",month:"short",day:"numeric",timeZone:e.timeZone}).format(r),Us={hour:3600*1e3},Ht=(r,e,t)=>{let s=Us[e];if(!s)return Ws(r,t);let o=new Date(r.getTime()+s);return`${ie(r,t)} \u2013 ${ie(o,t)}`},u=(r,{language:e,currency:t})=>typeof r!="number"||!Number.isFinite(r)?"-":new Intl.NumberFormat(e,{...Gt(t),signDisplay:"negative"}).format(r),Gt=r=>r?He(r):{minimumFractionDigits:2,maximumFractionDigits:2},He=r=>({style:"currency",currency:r,currencyDisplay:"narrowSymbol"}),Pt=(r,{language:e,currency:t}={})=>{let o=10**new Intl.NumberFormat(e,Gt(t)).resolvedOptions().maximumFractionDigits;return Math.round(r*o)/o},Y=(r,{language:e,currency:t})=>{if(typeof r!="number"||!Number.isFinite(r))return"-";let s=t?{...He(t),signDisplay:"exceptZero"}:{minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:"exceptZero"};return new Intl.NumberFormat(e,s).format(r)},zs=new Set(["actualCost","costAtGridPrice","energyUsed"]),Ks=new Set(["costSavings"]),x=(r,e)=>{if(typeof r!="number"||!Number.isFinite(r))return"";let t=Pt(r,e);return t===0?"":t>0?"gain":"loss"},Ys=new Set(["actualCost","costAtGridPrice","costSavings"]),V=(r,e,t)=>{if(typeof e!="number"||!Number.isFinite(e))return"";let s=Ys.has(r)?Pt(e,t):e;return s===0?"":zs.has(r)?s<0?"gain":"loss":Ks.has(r)?s>0?"gain":"loss":""},q=(r,e)=>{if(!Array.isArray(r))return"-";let[t,s]=r;if(![t,s].every(a=>Number.isFinite(a)))return"-";if(t===s)return u(t,e);let[o,n]=t<=s?[t,s]:[s,t];return`${u(o,e)} - ${u(n,e)}`},v=(r,{language:e})=>typeof r!="number"||!Number.isFinite(r)?"-":`${new Intl.NumberFormat(e,{maximumFractionDigits:1}).format(r)} kWh`,jt={EUR:{symbol:"c",per:100},USD:{symbol:"\xA2",per:100},GBP:{symbol:"p",per:100}},le=(r,{language:e})=>typeof r!="number"||!Number.isFinite(r)?"-":new Intl.NumberFormat(e,{minimumFractionDigits:r===0?0:2,maximumFractionDigits:2}).format(r),ce=({language:r,currency:e})=>e?Bt(r,e):"",Bt=(r,e)=>new Intl.NumberFormat(r,He(e)).formatToParts(0).find(t=>t.type==="currency")?.value??"",xe=({language:r,currency:e})=>{if(!e)return"/kWh";let t=jt[e];return`${t?t.symbol:Bt(r,e)}/kWh`},ke=(r,{language:e,currency:t})=>{if(typeof r!="number"||!Number.isFinite(r))return"-";let s=t?jt[t]:void 0;return new Intl.NumberFormat(e,{minimumFractionDigits:s?1:0,maximumFractionDigits:s?2:3}).format(s?r*s.per:r)},Z=(r,{language:e})=>typeof r!="number"||!Number.isFinite(r)?"-":new Intl.NumberFormat(e,{style:"percent",maximumFractionDigits:0}).format(r),k=r=>String(r).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;"),de=(r,{language:e})=>r?new Intl.DateTimeFormat(e,Mt).formatRange(r.start,r.end):"";var Ut="common",zt="home_energy_advisor",Wt=`component.${zt}.${Ut}.card_`,Pe=Object.freeze({paid:"Paid",would_have_paid:"Would have paid",saved:"Saved",lost:"Lost",range_column:"Paid (min-max)",range_note:"Paid (min-max) is the widest range these readings allow, not a typical error: a meter that reports every 30-90 minutes leaves the exact moment of use unknown.",range_whole_home:"What you paid could honestly sit between {range} - the widest these readings allow, not a typical error.",range_device:"What you paid could be between {range}.",range_note_rollover:"Hover over or tap a figure in Paid to see the range it could honestly have been. That range is the widest these readings allow, not a typical error: a meter that reports every 30-90 minutes leaves the exact moment of use unknown.",forgone_column:"Could have earned",forgone_note:"Could have earned is what the generation each device used could have earned had you exported it instead, at your export rate at the time. It is money you did not receive, not money you paid, and it is not part of Paid.",forgone_hidden_note:"Could have earned, what the generation each device used could have earned had you exported it instead, is shown on a wider screen.",device_costs_note:"The solid part of each bar is what the device cost. The whole bar is what it would have cost had all its energy come from the grid, at your grid price at the time.",compared:"{change} vs {before}",compared_period:"{period} vs {compared}",saved_share:"{percent} of what you would have paid was saved.",lost_share:"{percent} more was paid than the grid would have cost.",change:"Change",compared_series:"Earlier period",device:"Device",energy:"Energy",rate:"Rate",total:"Total",grid:"Grid",generation:"Generation",battery:"Battery",from_grid:"From the grid",from_generation:"From generation",from_battery:"From the battery",from_battery_grid:"From battery (grid)",of_which_stored_solar:"Of which stored generation",energy_used_came_from:"Where the {energy} of energy used came from",including_stored_solar:"including stored generation",energy_used:"Energy used",unaccounted:"Unaccounted",self_sufficiency_note:"Generation stored in the battery, such as solar, counts as your own. Battery energy charged from the grid does not, and is shown on its own.",household:"Household",generation_saved:"Generation saved",battery_saved:"Battery saved",exports_earned:"Exports earned",installation_note:"For the whole home: your own generation, your battery and your exports, measured against your current tariff. What the battery lost is taken off what it saved.",no_installation:"There is no generation or battery here, so nothing for an installation to have earned.",title_installation:"What your installation earned",title_plans:"Compare tariff plans",tab_summary:"Summary",tab_devices:"Devices",tab_tariffs:"Tariffs",plans_your_plan:"Current plan",plans_cheapest:"Cheapest",plans_on_now:"Your plan",plans_since:"Your plan since {date}",plans_until:"Your plan until {date}",plans_from:"Your plan from {date}",plans_archived_one:"{count} plan is archived and not shown. To bring it back, untick Archived in its settings.",plans_archived_many:"{count} plans are archived and not shown. To bring one back, untick Archived in its settings.",plans_energy:"Import cost",plans_export:"Export income",plans_daily:"Daily charges",plans_plan:"Plan",plans_you_pay:"What you pay",plans_you_earn:"What you earn",plans_market_price:"Market price",plans_export_rate:"Export",plans_per_day:"{amount}/day",plans_total:"Total",plans_without_group:"Buying everything",plans_without:"from the grid",plans_saves:"your installation saves you {amount}",plans_costs_more:"your installation costs you {amount} more",plans_vs_current:"vs current plan",plans_same_short:"The same",plans_in_credit:"{amount} in credit",plans_cheaper:"{amount} cheaper",plans_dearer:"{amount} dearer",plans_flows:"Imported {imported} and exported {exported} in this period.",plans_flows_compared:"Imported {imported} and exported {exported} in the hours compared.",plans_flows_import:"Imported {imported} in this period.",plans_flows_import_compared:"Imported {imported} in the hours compared.",plans_breakdown_hidden:"Import cost, export income and daily charges are shown on a wider screen.",plans_breakdown_hidden_import:"Import cost and daily charges are shown on a wider screen.",plans_breakdown_hidden_demand:"Import cost, export income, daily charges and demand charges are shown on a wider screen.",plans_breakdown_hidden_import_demand:"Import cost, daily charges and demand charges are shown on a wider screen.",plans_incomplete:"Not every hour has a price, so it cannot be compared. Edit the plan to finish its bands.",plans_note:"For the whole home: each plan priced at the electricity you actually imported and exported, as if your battery had run the same way. Prices are compared as you entered them.",plans_no_readings:"Your grid meters recorded nothing in this period, so there is nothing to compare.",plans_no_current:"Your current plan could not be priced for this period, so no plan is compared with it.",plans_current_daily_missing:"Plans are compared with your current plan once it has its daily charge: Settings > Repairs asks for it.",plans_your_prices:"The prices you pay",plans_your_export_price:"Your export price",plans_daily_missing:"Not given yet",plans_installation_saved:"Your installation saved you {saved}: on {plan}, buying everything from the grid, you'd have paid {without}, and you paid {paid}.",plans_installation_cost_more:"Your installation cost you {saved} more: on {plan}, buying everything from the grid, you'd have paid {without}, and you paid {paid}.",plans_installation_hint:"To see what your installation saved you, tick The plan I'd be on without my installation in that plan's settings.",plans_demand:"Demand charges",plans_demand_missing:"No reading",plans_demand_note:"Demand charges are counted in Buying everything from the grid too, so what your installation saves leaves out what it saved by lowering your peak.",plans_no_price:"{sensors} recorded no statistics in this period, so it cannot be compared. Check it in Developer Tools > Statistics: a price sensor needs the state class measurement for Home Assistant to keep them.",plans_no_price_current:"{sensors} has no statistics for some of this period, so your current plan cannot be priced. To price those hours, add the plans you were on, each with the day it started, under Plans you've been on, in your current plan's settings. To keep its statistics from now on, give the sensor the state class measurement.",plans_current_history_from:"Hours your price sensors have no statistics for are priced at the plan you were on that day: {plans}.",plans_export_unpaid:"{amount} of export not paid: capped at each month's energy cost.",plans_export_carried:"{amount} of export carried forward and not yet used.",plans_left_out_meters:"Left out of every plan, daily charges included: {when}. Your grid meters recorded nothing then.",plans_left_out_price:"Left out of every plan, daily charges included: {when}. {sensor} recorded no statistics then. Check it in Developer Tools > Statistics.",plans_left_out_many:"Left out of every plan, daily charges included: {when}. {sources} recorded nothing then. Check any sensor named in Developer Tools > Statistics.",plans_your_grid_meters:"your grid meters",plans_stretch:"{from} to {to}",plans_stretch_kwh:"{from} to {to} ({kwh})",plans_left_out_impossible:"Left out of every plan, daily charges included: {when}. {sensor} recorded more than a home can use in an hour then. Correct it from Settings > Repairs.",plans_open:"Select a plan to see its total line by line, as a bill lists it.",plans_rate:"Rate",plans_used:"Used",plans_amount:"Amount",plans_day:"{days} day",plans_days:"{days} days",plans_unnamed_price:"Price",plans_export_beyond:"Export beyond its allowance",plans_capped:"Not paid under the export cap",plans_average:"average {rate}",plans_average_title:"{average} on average: your cheapest price is {cheapest} and your dearest {dearest}.",plans_average_title_market:"{average} on average: the cheapest hour you imported in was {cheapest}, and the dearest {dearest}.",plans_average_note:"The average is the import cost divided by the kWh imported: worked out from your use, not one of the plan's prices.",plans_market_hourly:"Market prices are applied hour by hour, at each hour's average.",plans_market_five_minutes:"Market prices are applied five minutes at a time.",plans_market_from:"Market prices are applied five minutes at a time from {date}, and hour by hour, at each hour's average, before that.",no_plans:"No tariff plans yet. Add one from the Home Energy Advisor integration, with Add tariff plan.",title_totals:"Cost summary",title_devices:"Cost by device",title_device_costs:"What each device cost",title_cost_over_time:"Cost over time",title_sources:"Where the energy came from",title_self_sufficiency:"Self-sufficiency",title_distribution:"Where the cost went",title_distribution_energy:"Where the energy went",no_devices:"No devices are being tracked yet.",no_devices_in_filter:"No tracked device matches what the page is showing.",title_filter:"Show",filter_everything:"Everything",filter_rooms:"Rooms",filter_floors:"Floors",filter_labels:"Labels",filter_devices:"Devices",filter_unfiled:"Not in one",device_untracked:"Untracked",hourly_shape_estimate:"One device's hourly shape is an estimate: each meter reading is spread across the hours it spanned, so cost may not land in the hour the energy was used.",still_accruing:"The last interval is still being counted, so its bar will grow. Figures are complete about twenty minutes behind the clock, which is how long meters are given to report.",statistics_failed:"Statistics could not be loaded.",loading:"Loading\u2026",no_picker:"Add an Energy date picker card to choose the range.",chart_not_loaded:"Home Assistant's chart component is not loaded. Adding any energy or statistics card to this dashboard will load it.",no_cost_in_period:"No cost recorded in this period.",no_energy_in_period:"No energy recorded in this period.",editor_title:"Title",editor_collection_key:"Energy period (collection key)",editor_devices:"Devices (all, if none are chosen)",editor_sort_by:"Order by",editor_layout:"Layout",editor_metric:"Measure by",editor_group_by_floor:"Group by floor",editor_group_by_area:"Group by area",editor_range:"Show the cost range as",editor_range_auto:"Automatic: a column where there is room",editor_range_rollover:"A rollover on Paid",editor_range_column:"Its own column",editor_hide_columns:"Columns to hide (Device and Paid are always shown)"}),Ge=new Map,Kt=new Map,Yt=r=>r?.locale?.language||r?.language||"en",$=r=>{let e=Yt(r);return Ge.has(e)||Ge.set(e,Vs(r,e).then(t=>(Kt.set(e,t),t))),Ge.get(e)},Vs=async(r,e)=>{try{let{resources:t}=await r.callWS({type:"frontend/get_translations",language:e,category:Ut,integration:[zt]});return Object.freeze({...Pe,...qs(t)})}catch(t){return console.warn("home-energy-advisor: falling back to English labels",t),Pe}},E=r=>Kt.get(Yt(r))??Pe,qs=r=>Object.fromEntries(Object.entries(r??{}).filter(([e,t])=>e.startsWith(Wt)&&t).map(([e,t])=>[e.slice(Wt.length),t])),h=(r,e)=>Object.entries(e).reduce((t,[s,o])=>t.replaceAll(`{${s}}`,o),r);var S=Object.freeze({energyUsed:"energy_used",actualCost:"actual_cost",costAtGridPrice:"cost_at_grid_price",energyFromGrid:"energy_from_grid",energyFromGeneration:"energy_from_generation",energyFromBattery:"energy_from_battery",energyFromBatterySolar:"energy_from_battery_solar",forgoneExport:"forgone_export"}),L=Object.freeze({costFloor:"lowest_possible_cost",costCeiling:"highest_possible_cost"}),je=()=>Object.fromEntries(Object.keys(S).map(r=>[r,0])),Xt=1440*60*1e3,Qt={hour:3600*1e3,day:Xt},Zs=2,X=(r,e)=>r?.statistics?.[e],he=r=>S.costAtGridPrice in(r?.statistics??{}),Jt=(r,e,t,s=!1)=>e==="costAtGridPrice"&&!he(r)?X(r,S.actualCost):e==="energyFromGrid"&&s?X(r,S.energyUsed):X(r,t),Xs=r=>[S.energyFromGrid,S.energyFromGeneration,S.energyFromBattery].some(e=>e in(r?.statistics??{})),Qs=r=>r.length>0&&!r.some(Xs),Q=(r,e=[])=>{let t=w(r);return Qs(t.length?t:e)},Js=(r,e)=>{let t=r.flatMap(s=>[...Object.values(S),...Object.values(L)].map(o=>X(s,o)).filter(Boolean));return!e?.statistics||r.length===0?t:[...t,...Object.values(L).map(s=>X(e,s)).filter(Boolean)]},er=(r,e)=>{if(!e)return r;let t=new Map(e.devices.map(s=>[s.key,s]));return{...r,totals:{...r.totals,before:e.totals},devices:r.devices.map(s=>({...s,before:t.get(s.key)})),seriesBefore:eo(e.series,r.period,e.period)}},eo=(r,e,t)=>{if(!r?.length)return;let s=e.start.getTime()-t.start.getTime();return r.map(o=>({...o,start:new Date(o.start.getTime()+s),actualStart:o.start}))},C=({start:r,end:e})=>e-r>Zs*Xt?"day":"hour",Vt=(r,e,t)=>{if(e!=="day")return new Date(r.getTime()+t*Qt.hour);let s=new Date(r);return s.setDate(s.getDate()+t),s},tr=(r,e)=>{if(!r.length||!e)return r;let t=C(e),s=new Map(r.map(a=>[a.start.getTime(),a])),o=r[0].start,n=[];for(let a=0;;a--){let l=Vt(o,t,a);if(l.getTime()<e.start.getTime())break;n.push(s.get(l.getTime())??qt(l))}n.reverse();for(let a=1;;a++){let l=Vt(o,t,a);if(l.getTime()>=e.end.getTime())break;n.push(s.get(l.getTime())??qt(l))}return n},qt=r=>({...je(),start:r,costSavings:0,accruing:!1}),Zt=new WeakMap,to=(r,e)=>{let t=r.connection??r,s=Zt.get(t);s||(s=new Map,Zt.set(t,s));let o=JSON.stringify(e),n=s.get(o);if(n)return n;let a=r.callWS(e).finally(()=>s.delete(o));return s.set(o,a),a},Be=async(r,e,t,s,o=null)=>{let n=Js(e,s),a=n.length?await to(r,{type:"recorder/statistics_during_period",start_time:t.start.toISOString(),end_time:t.end.toISOString(),statistic_ids:n,period:C(t),types:["change"]}):{},l=Q(r,e),i=oo(e.map(c=>so(c,a,t,l)));return{period:t,gridOnly:l,devices:i,totals:ao(i),wholeHome:rr(s,a,t),series:ro(e,a,t,o,l)}},rr=(r,e,t)=>{if(!r)return;let s={};for(let[o,n]of Object.entries(L)){let a=e?.[X(r,n)];if(!Array.isArray(a))return;s[o]=or(a,t)}return s},ro=(r,e,t,s,o)=>{let n=new Map,a=new Set(r.filter(i=>i.gross).map(i=>i.key));for(let i of r.filter(c=>!a.has(c.upstream)))for(let[c,d]of Object.entries(S)){let p=e?.[Jt(i,c,d,o)];for(let m of sr(p,t)){let _=n.get(m.start)??je();_[c]+=m.change,n.set(m.start,_)}}let l=Qt[C(t)]??0;return[...n.entries()].sort(([i],[c])=>i-c).map(([i,c])=>({...c,start:new Date(i),costSavings:c.costAtGridPrice-c.actualCost,accruing:s?i+l>s.getTime():!1}))},so=(r,e,t,s)=>{let o=Object.fromEntries(Object.entries(S).map(([n,a])=>[n,or(e?.[Jt(r,n,a,s)],t)]));return{...r,...o,...rr(r,e,t),costSavings:o.costAtGridPrice-o.actualCost}},oo=r=>{let e=new Map;for(let t of r)t.upstream&&e.set(t.upstream,[...e.get(t.upstream)??[],t]);return r.map(t=>{if(!t.gross)return t;let s={...t};for(let o of Object.keys(S)){let n=(e.get(t.key)??[]).reduce((a,l)=>a-l[o],t[o]);s[o]=Math.abs(n)<no(o)?0:n}return s.costSavings=s.costAtGridPrice-s.actualCost,s})},no=r=>r.startsWith("energy")?5e-4:.005,sr=(r,{start:e,end:t})=>{if(!Array.isArray(r))return[];let s=[];for(let o of r){let n=new Date(o.start).getTime();n<e.getTime()||n>=t.getTime()||typeof o.change=="number"&&s.push({start:n,change:o.change})}return s},or=(r,e)=>sr(r,e).reduce((t,s)=>t+s.change,0),ao=r=>({...r.reduce((t,s)=>{for(let o of Object.keys(t))t[o]+=s[o];return t},{...je(),costSavings:0}),...io(r)}),io=r=>{let e=Object.keys(L);return!r.length||!r.every(t=>e.every(s=>s in t))?{}:Object.fromEntries(e.map(t=>[t,r.reduce((s,o)=>s+o[t],0)]))};var lo=`
  :host {
    --hea-space-xs: 4px;
    --hea-space-s: 8px;
    --hea-space-m: 12px;
    --hea-space-l: 16px;
  }
  /* Fills the grid cell it is given, as Home Assistant's energy usage graph
     card does, so cards side by side in a grid or a stack end level. Alone in
     a cell or in a masonry view the cell is only as tall as the card, and
     nothing changes (discussion 72, HEA-332). */
  ha-card { height: 100%; }
  .body { padding: var(--hea-space-l); }
  .period {
    margin-top: var(--hea-space-l);
    color: var(--secondary-text-color);
    font-size: 0.9em;
  }
  .hint {
    margin-top: var(--hea-space-xs);
    color: var(--secondary-text-color);
    font-size: 0.8em;
  }
  .message { margin: 0; color: var(--secondary-text-color); }
  /* Home Assistant's own energy-graph chip, reproduced rather than used: that
     element is registered by their energy cards, so a dashboard carrying only
     ours may never have loaded it. */
  .chip {
    font-size: var(--ha-font-size-m, 14px);
    font-weight: var(--ha-font-weight-medium, 500);
    line-height: normal;
    white-space: nowrap;
    padding: var(--ha-space-1, 4px) var(--ha-space-2, 8px);
    border-radius: var(--ha-border-radius-md, 8px);
    border: 1px solid var(--divider-color);
  }
  .chip:empty { display: none; }
`,co=`
  .loss { color: var(--error-color, #db4437); }
  .gain { color: var(--success-color, #4caf50); }
`,D="(max-width: 767px)",O=class extends HTMLElement{static cardStyle="";static narrowQuery="";static titleKey="";_titleKey(){return this.constructor.titleKey}get _labels(){return E(this._hass)}constructor(){super(),this.attachShadow({mode:"open"}),this._state="loading",this._request=0}setConfig(e){if(e.devices!==void 0&&!Array.isArray(e.devices))throw new Error("`devices` must be a list of device keys");this._config=e,this._render()}set hass(e){this._hass=e,this._subscription?this._subscription.retry(e):this._subscribe(),this._refetchIfDevicesChanged()}connectedCallback(){this._render(),this._hass&&!this._subscription&&this._subscribe(),this._watchScreen()}disconnectedCallback(){this._subscription?.unsubscribe(),this._subscription=null,this._unfilter?.(),this._unfilter=null,this._screen?.removeEventListener?.("change",this._onScreenChange),this._screen=null}_watchScreen(){let{narrowQuery:e}=this.constructor;!e||this._screen||(this._screen=globalThis.matchMedia?.(e),this._onScreenChange??=()=>this._render(),this._screen?.addEventListener?.("change",this._onScreenChange))}_isNarrow(){return!!globalThis.matchMedia?.(D)?.matches}_subscribe(){this._subscription=Ct(this._hass,this._config?.collection_key,e=>{this._period=e,this._scheduleFetch()}),this._unfilter=be(this._config?.collection_key,()=>this._scheduleFetch())}_scheduleFetch(){this._fetchPending||(this._fetchPending=!0,queueMicrotask(()=>{this._fetchPending=!1,this._fetch()}))}_refetchIfDevicesChanged(){let e=this._devices().map(t=>t.key).join(",");e!==this._deviceKeys&&(this._deviceKeys=e,this._period&&this._scheduleFetch())}_devices(){let e=w(this._hass),t=this._config?.devices,s=t?e.filter(n=>t.includes(n.key)):e,o=this._filter();return s.filter(n=>Lt(n,o))}_filter(){return ae(this._config?.collection_key)}_isFiltered(){return!!this._config?.devices||this._filter().kind!=="all"}async _fetch(){if(!this._hass||!this._period)return;let e=this._devices(),t=++this._request;if(await $(this._hass),e.length===0){this._state="empty",this._render();return}let s=this._isFiltered()?void 0:H(this._hass);try{let o=Ft(this._hass),[n,a]=await Promise.all([Be(this._hass,e,this._period,s,o),this._period.compare?Be(this._hass,e,this._period.compare,s):void 0]);if(t!==this._request)return;this._result=er(n,a),this._state="ready"}catch(o){if(t!==this._request)return;this._state="error",console.error(`${this.localName}: could not load statistics`,o)}this._render()}_render(){let e=K(this._hass);this.shadowRoot.innerHTML=`
      <style>${lo}${this.constructor.cardStyle}${co}</style>
      <ha-card>
        <div class="body" data-state="${this._state}">${this._content(e)}</div>
      </ha-card>
    `;let t=this._config?.title??this._labels[this._titleKey()];t&&this._writeHeader(t,e),this._afterRender()}_writeHeader(e,t){let s=this.shadowRoot.querySelector("ha-card"),o=this._headerChip(t);if(o===void 0){s.setAttribute("header",e);return}s.insertAdjacentHTML("afterbegin",`<div class="card-header" style="display: flex; justify-content: space-between;
         align-items: center; gap: var(--hea-space-s); padding-bottom: 0;">
        <span class="title">${k(e)}</span>
        <span class="chip">${k(o)}</span>
      </div>`)}_headerChip(){}_afterRender(){}_content(e){return this._state==="loading"?`<p class="message" role="status">${this._labels.loading}</p>`:this._state==="empty"?`<p class="message">${this._labels.no_devices}</p>`:this._state==="error"?`<p class="message">${this._labels.statistics_failed}</p>`:`${this._body(e)}${this._caption(e)}`}_caption(e){let t=this._period?.fallback?`<div class="hint">${this._labels.no_picker}</div>`:"";return`<div class="period">${this._periodLabel(e)}</div>${t}`}_periodLabel(e){let t=de(this._period,e),s=this._period?.compare;return s?h(this._labels.compared_period,{period:t,compared:de(s,e)}):t}},y=(r,e,{name:t,description:s})=>{customElements.get(r)||customElements.define(r,e),globalThis.customCards=globalThis.customCards??[],globalThis.customCards.some(o=>o.type===r)||globalThis.customCards.push({type:r,name:t,description:s})};var ho={title:"editor_title",collection_key:"editor_collection_key",devices:"editor_devices",sort_by:"editor_sort_by",layout:"editor_layout",metric:"editor_metric",group_by_floor:"editor_group_by_floor",group_by_area:"editor_group_by_area",range:"editor_range",hide_columns:"editor_hide_columns"},f=class extends HTMLElement{constructor(){super(),this.attachShadow({mode:"open"})}setConfig(e){this._config=e,this._render()}set hass(e){this._hass=e,this._render(),$(e).then(()=>this._render())}_extraSchema(){return[]}_render(){if(!this._config)return;let e=this.shadowRoot.querySelector("ha-form");e||(e=document.createElement("ha-form"),e.computeLabel=t=>E(this._hass)[ho[t.name]]??t.name,e.addEventListener("value-changed",t=>this._report(t.detail.value)),this.shadowRoot.append(e)),e.hass=this._hass,e.data=this._config,e.schema=this._schema()}_schema(){return[{name:"title",selector:{text:{}}},{name:"collection_key",selector:{text:{}}},{name:"devices",selector:{select:{multiple:!0,mode:"list",options:w(this._hass).map(e=>({value:e.key,label:e.name}))}}},...this._extraSchema()]}_report(e){this.dispatchEvent(new CustomEvent("config-changed",{detail:{config:uo({...this._config,...e})},bubbles:!0,composed:!0}))}},uo=r=>Object.fromEntries(Object.entries(r).filter(([,e])=>e!==""&&e!==void 0&&e!==null&&!(Array.isArray(e)&&e.length===0))),b=(r,e)=>{customElements.get(r)||customElements.define(r,e)};var F=class extends O{static chartTag="ha-chart-base";static bearingCard={type:"statistics-graph",entities:[]};static emptyKey="no_cost_in_period";static chartHeight="clamp(320px, 40vw, 480px)";static cardStyle=`
    ha-chart-base { display: block; --chart-max-height: none; }
  `;constructor(){super(),this._chartReady=!!customElements.get(this.constructor.chartTag)}getCardSize(){return 6}connectedCallback(){super.connectedCallback(),this._chartReady||this._loadChartComponent()}async _loadChartComponent(){let{chartTag:e,bearingCard:t}=this.constructor;customElements.whenDefined(e).then(()=>{this._chartReady=!0,this._render()});try{await(await globalThis.loadCardHelpers?.())?.createCardElement(t)}catch(s){console.warn(`${e}: could not be loaded`,s)}}_isEmpty(){return(this._result?.series??[]).length===0}_body(){return this._chartReady?this._isEmpty()?`<p class="message">${this._labels[this._emptyKey()]}</p>`:this._chartMarkup():`<p class="message">${this._labels.chart_not_loaded}</p>`}_emptyKey(){return this.constructor.emptyKey}_chartMarkup(){return'<ha-chart-base chart-type="bar"></ha-chart-base>'}_afterRender(){let e=this.shadowRoot.querySelector(this.constructor.chartTag);e&&(e.hass=this._hass,this._draw(e))}_chartHeight(){return this.constructor.chartHeight}_draw(e){e.height=this._chartHeight(),e.data=this._series(),e.options=this._options(this._chartLocale())}_chartLocale(){return K(this._hass)}_colour({variable:e,fallback:t}){return getComputedStyle(this).getPropertyValue(e).trim()||t}};var po=/^#([\da-f]{3}|[\da-f]{6})$/i,mo=/^rgba?\(([^)]+)\)$/i,We=r=>{let e=po.exec(String(r).trim());if(e){let o=e[1];return(o.length===3?[...o].map(a=>a+a):[0,2,4].map(a=>o.slice(a,a+2))).map(a=>Number.parseInt(a,16))}let t=mo.exec(String(r).trim());if(!t)return;let s=t[1].split(/[\s,/]+/).filter(Boolean).slice(0,3).map(Number);return s.length===3&&s.every(Number.isFinite)?s:void 0},N=(r,e)=>{let t=We(String(r).trim());return t?`rgba(${t.join(", ")}, ${e})`:r},_o=([r,e,t])=>(.2126*r+.7152*e+.0722*t)/255,J=r=>{let e=We(fo(r));return e?_o(e)>.5:!1},fo=r=>{let e=[r,r?.ownerDocument?.documentElement].filter(Boolean);for(let t of e){let s=getComputedStyle(t),o=s.getPropertyValue("--primary-text-color").trim()||s.color;if(We(o))return o}return""};var nr=Object.freeze({variable:"--primary-color",fallback:"#03a9f4"}),ar=Object.freeze({variable:"--success-color",fallback:"#4caf50"}),go=Object.freeze({paid:"paid",would_have_paid:"would-have-paid",saved:"saved"}),Ee=`
  .swatch {
    display: inline-block;
    box-sizing: border-box;
    width: 0.62em;
    height: 0.62em;
    margin-right: 0.45em;
    border-radius: 2px;
  }
  .swatch.paid { background: var(--primary-color, #03a9f4); }
  .swatch.saved { background: var(--success-color, #4caf50); }
  .swatch.would-have-paid { border: 1.5px solid var(--primary-text-color, #212121); }
`,Se=r=>{let e=typeof r=="string"?go[r]:void 0;return e?`<span class="swatch ${e}" aria-hidden="true"></span>`:""};var M=(r,e,t,{bold:s=!1}={})=>{let o=document.createElement("div");o.style.display="flex",o.style.justifyContent="space-between",o.style.gap="16px",s&&(o.style.fontWeight="bold");let n=document.createElement("span");n.textContent=r;let a=document.createElement("span");return a.textContent=e,a.style.fontVariantNumeric="tabular-nums",t&&(a.style.color=t),o.append(n,a),o},yo=r=>{let e=document.createElement("span");return e.style.display="inline-block",e.style.width="10px",e.style.height="10px",e.style.borderRadius="10px",e.style.marginInlineEnd="4px",e.style.verticalAlign="middle",e.style.backgroundColor=r,e},ir=(r,e,t,s)=>{let o=M(e,t,s);return o.firstChild.prepend(yo(r)),o},Ae=r=>{let e=document.createElement("div");return e.textContent=r,e.style.fontWeight="bold",e.style.textAlign="center",e.style.marginBottom="4px",e},lr=r=>{let e=document.createElement("div");return e.textContent=r,e.style.marginTop="4px",e.style.maxWidth="260px",e.style.whiteSpace="normal",e.style.opacity="0.7",e};var ur="hea-cost-over-time-card",pr=`${ur}-editor`,bo={hour:3600*1e3,day:1440*60*1e3},vo=50,wo=.5,xo=(r,e)=>{if(!r.length||!e)return 0;let t=bo[C(e)]??0,s=r.length>=2?r[1].start.getTime()-r[0].start.getTime():void 0;return(s?Math.min(s,t):t)/2},G={paid:{id:"paid",name:"paid",...nr},saved:{id:"saved",name:"saved",...ar}},mr={variable:"--error-color",fallback:"#db4437"},ko={gain:{variable:"--success-color",fallback:"#4caf50"},loss:mr},Ue=r=>r.value?.[1]??0,Eo=r=>r.value?.[2],So=.45,$e={id:"before",name:"compared_series",variable:"--secondary-text-color",fallback:"#727272"},ze=class extends F{static titleKey="title_cost_over_time";static getConfigElement(){return document.createElement(pr)}_series(){let e=tr(this._result?.series??[],this._result?.period),t=this._colour(mr),s=this._labels,o=this._result?.seriesBefore,n=xo(e,this._result?.period),a={...hr(G.paid,this._colour(G.paid),s),data:e.map(i=>cr(i,dr(i,i.actualCost,n)))},l={...hr(G.saved,this._colour(G.saved),s),data:e.map(i=>{let c=dr(i,i.costSavings,n),d=i.costSavings<0?_r(t):void 0;return cr(i,c,d)})};return[...fe(this._result?.gridOnly?[a]:[a,l]),...o?.length?[{id:$e.id,name:s[$e.name],type:"line",symbol:"none",lineStyle:{type:"dashed",width:2},itemStyle:{color:this._colour($e)},data:o.map(i=>[i.start.getTime()+n,i.costAtGridPrice])}]:[]]}_caption(e){return`${super._caption(e)}${this._stillAccruingNote()}`+this._accrualNote()}_stillAccruingNote(){return(this._result?.series??[]).some(e=>e.accruing)?`<div class="hint">${this._labels.still_accruing}</div>`:""}_accrualNote(){return this._devices().length!==1||!this._period||C(this._period)!=="hour"?"":`<div class="hint">${this._labels.hourly_shape_estimate}</div>`}_tooltipFor(e,t){let s=(Array.isArray(e)?e:[e]).filter(i=>i.componentSubType==="bar"),o=s.filter(i=>Ue(i)!==0);if(!o.length)return;let n=this._bucketAt(s.map(Eo).find(i=>i!==void 0)),a=document.createElement("div");a.append(Ae(this._spanOf(n,t)));for(let i of o)a.append(this._tooltipRowFor(i,t));let l=s.reduce((i,c)=>i+Ue(c),0);return o.length>1&&a.append(M(this._labels.would_have_paid,u(l,t),void 0,{bold:!0})),n?.accruing&&a.append(lr(this._labels.still_accruing)),a}_tooltipRowFor(e,t){let s=Ue(e),o=e.seriesId===G.saved.id?x(s,t):"",n=o==="loss"?this._labels.lost:e.seriesName;return ir(e.color,n,u(s,t),o?this._colour(ko[o]):void 0)}_bucketAt(e){if(e!==void 0)return(this._result?.series??[]).find(t=>t.start.getTime()===e)}_spanOf(e,t){return!e||!this._period?"":Ht(e.start,C(this._period),t)}_headerChip(e){let t=this._result?.totals?.actualCost;return Number.isFinite(t)&&!this._isEmpty()?u(t,e):""}_axisBounds(){if(!this._period)return{};let{start:e,end:t}=this._period,s=new Date(t.getTime()-1);return C(this._period)==="hour"?s.setMinutes(30,0,0):(s.getHours()===0&&s.setHours(s.getHours()-1),s.setHours(0,0,0,0)),{min:e.getTime(),max:s.getTime()}}_options(e){let t=this._labels;return{xAxis:{type:"time",...this._axisBounds()},grid:{top:15,bottom:0,left:1,right:1,containLabel:!0},yAxis:{type:"value",name:ce(e),nameGap:2,nameTextStyle:{align:"left"},boundaryGap:[0,0],splitNumber:5,splitLine:{show:!0},axisLabel:{formatter:s=>le(s,e),hideOverlap:!0}},tooltip:{trigger:"axis",axisPointer:{type:"shadow"},formatter:s=>this._tooltipFor(s,e)},legend:{show:!0,type:"custom",data:[G.paid,G.saved,...this._result?.seriesBefore?.length?[$e]:[]].map(s=>({id:s.id,name:t[s.name],itemStyle:{color:this._colour(s)}}))}}}},cr=(r,e,t=void 0)=>r.accruing?{value:e,itemStyle:{...t,opacity:So}}:t?{value:e,itemStyle:t}:e,dr=(r,e,t)=>[r.start.getTime()+t,e,r.start.getTime()],hr=({id:r,name:e},t,s)=>({id:r,name:s[e],type:"bar",stack:"cost",barMaxWidth:vo,itemStyle:_r(t)}),_r=r=>({color:N(r,wo),borderColor:r,borderWidth:1}),Ke=class extends f{},Ao=()=>{b(pr,Ke),y(ur,ze,{name:"Home Energy Advisor: Cost over time",description:"What the period cost, stacked against what it would have cost at grid price."})};Ao();var ue=(r,e)=>{let t=e?.statistics?.cost_savings;return!!(t&&r?.states?.[t])},fr=(r,e)=>({costSavings:r?.statistics?.cost_savings,batterySavings:r?.statistics?.battery_savings,lossesPaid:(e??[]).filter(t=>!t.untracked&&!t.upstream).filter(t=>!he(t)).map(t=>t.statistics?.actual_cost).filter(Boolean)}),gr=(r,e)=>{let t=e?.cost_sensors??{},s=[];for(let o of r?.energy_sources??[]){if(o?.type!=="grid")continue;let n=Array.isArray(o.flow_to)?o.flow_to:[o];for(let a of n){let l=a?.stat_compensation||a?.stat_energy_to&&t[a.stat_energy_to];l&&!s.includes(l)&&s.push(l)}}return s},yr=r=>[r.costSavings,r.batterySavings,...r.lossesPaid??[],...r.exportsEarned??[]].filter(Boolean),br=(r,e,t)=>{let s=m=>$o(r?.[m],t),o=s(e.costSavings),n=!!e.batterySavings,a=n?s(e.batterySavings):0,l=(e.lossesPaid??[]).reduce((m,_)=>m+s(_),0),i=e.exportsEarned??[],c=o-a,d=n?a-l:void 0,p=i.length?i.reduce((m,_)=>m+s(_),0):void 0;return{generationSaved:c,batterySaved:d,exportsEarned:p,total:c+(d??0)+(p??0)}},$o=(r,{start:e,end:t})=>{if(!Array.isArray(r))return 0;let s=0;for(let o of r){let n=new Date(o.start).getTime();n<e.getTime()||n>=t.getTime()||typeof o.change=="number"&&(s+=o.change)}return s};var Xe="hea",xr="Home Energy Advisor",Oo="mdi:home-lightning-bolt",vr=`ll-strategy-dashboard-${Xe}`,wr=`ll-strategy-view-${Xe}`,A=4,kr=[{type:"custom:hea-totals-card"},{type:"custom:hea-devices-card",sort_by:"actual_cost"}],Er=[{type:"custom:hea-cost-over-time-card"},{type:"custom:hea-sources-card",sort_by:"energy_used"}],Ve=[{type:"custom:hea-device-costs-card"},{type:"custom:hea-distribution-card"},{type:"custom:hea-self-sufficiency-card"}],Sr={type:"custom:hea-installation-card"},To=new Set(["custom:hea-sources-card","custom:hea-self-sufficiency-card"]),Oe=(r,e)=>e?r.filter(t=>!To.has(t.type)):r,Co=r=>ue(r,H(r))?[...Ve,Sr]:Ve,Fo=r=>({...r,grid_options:{columns:"full",rows:"auto"}}),T=(r,e)=>({type:"grid",column_span:e,cards:r.map(Fo)}),Ro=()=>({card:{type:"horizontal-stack",cards:[{type:"energy-date-selection",vertical_opening_direction:"up"},{type:"custom:hea-filter-card"}]},max_width:1600}),Ar=r=>({type:"sections",max_columns:A,sections:[{type:"grid",cards:[{type:"markdown",content:E(r).no_devices}]}]}),$r={type:"custom:hea-plans-card"},Io=async r=>{try{let e=await r.callWS({type:"home_energy_advisor/list_plans"});return Array.isArray(e?.plans)&&e.plans.some(t=>!t.current)}catch{return!1}},Or=r=>({type:"sections",max_columns:A,sections:r.filter(e=>e.cards.length>0),footer:Ro()}),Do=(r,e)=>{if(w(r).length===0)return Ar(r);let t=Q(r);return Or([T(kr,A),T(Oe(Er,t),A/2),T(Oe(Co(r),t),A/2),...e?[T([$r],A)]:[]])},[No,Lo]=kr,[Mo,Ho]=Er,[Go,Po,jo]=Ve,Ye=(r,{path:e,titleKey:t,icon:s},o)=>({...Or(o),path:e,title:E(r)[t],icon:s}),Bo=(r,e)=>{if(w(r).length===0)return[Ar(r)];let t=Q(r),s=ue(r,H(r))?[Sr]:[],o=[Ye(r,{path:"summary",titleKey:"tab_summary",icon:"mdi:view-dashboard"},[T([No],A),T([Mo,...s],A/2),T(Oe([Po,jo],t),A/2)]),Ye(r,{path:"devices",titleKey:"tab_devices",icon:"mdi:format-list-bulleted"},[T([Lo],A),T([Go],A/2),T(Oe([Ho],t),A/2)])];return e&&o.push(Ye(r,{path:"tariffs",titleKey:"tab_tariffs",icon:"mdi:cash-multiple"},[T([$r],A)])),o},Tr=async r=>{let[,e]=await Promise.all([$(r),Io(r)]);return e},qe=class extends HTMLElement{static async generate(e,t){return{views:Bo(t,await Tr(t))}}static noEditor=!0;static getCreateSuggestions(){return{title:xr,icon:Oo}}},Ze=class extends HTMLElement{static async generate(e,t){return Do(t,await Tr(t))}},Wo=r=>{globalThis.customStrategies=globalThis.customStrategies??[],globalThis.customStrategies.some(e=>e.type===r.type)||globalThis.customStrategies.push(r)},Uo=()=>{customElements.get(vr)||customElements.define(vr,qe),customElements.get(wr)||customElements.define(wr,Ze),Wo({type:Xe,strategyType:"dashboard",name:xr,description:"What each device cost to run, and what solar and the battery saved."})};Uo();var Qe=Object.keys(S),zo=Object.keys(L),Cr=r=>{let e=new Map;for(let t of r){if(!t.upstream)continue;let s=e.get(t.upstream);s?s.push(t):e.set(t.upstream,[t])}return e},Je=(r,e)=>({...r,key:`${r.key}${Ko}`,name:`${r.name} ${e.device_untracked}`,upstream:r.key,untracked:!1,gross:!1,residualOf:r.key}),Ko="__untracked",Fr=(r,e)=>r.gross&&Qe.every(t=>!r[t])?[]:[Je(r,e)],Yo=r=>{let e=Object.fromEntries(Qe.map(t=>[t,0]));for(let t of r)for(let s of Qe)e[s]+=t[s]??0;for(let t of zo)e[t]=r.every(s=>typeof s[t]=="number")?r.reduce((s,o)=>s+o[t],0):void 0;return e.costSavings=e.costAtGridPrice-e.actualCost,e},Te=(r,e)=>{let t=Cr(r);return t.size===0?r:r.flatMap(s=>t.has(s.key)?Fr(s,e):[s])},Rr=(r,e,t=s=>s)=>{let s=Cr(r);if(s.size===0)return t(r).map(n=>({device:n,depth:0}));let o=(n,a)=>{if(!s.has(n.key))return[{device:n,depth:a}];let i=t([...s.get(n.key),...Fr(n,e)]).flatMap(d=>o(d,a+1)),c=i.filter(d=>!d.device.subtotal).map(d=>d.device);return[{device:{...n,...Yo(c),subtotal:!0},depth:a},...i]};return t(r.filter(n=>!n.upstream)).flatMap(n=>o(n,0))};var R=Object.freeze(["#0072b2","#e69f00","#009e73","#cc79a7","#56b4e9","#d55e00","#8c6bb1","#3d9970"]),Vo=Object.freeze(["#4b46b3","#8d9b1f","#00a2ab","#b07ad2","#7fa0ee","#a8761b","#b26596","#5b8f3f"]),et=Object.freeze([R,Vo]),Ja=R.length*et.length,ee=Object.freeze({variable:"--secondary-text-color",fallback:"#8a8a8a"}),te=r=>{let e=(r??[]).filter(t=>!t.untracked).map(t=>t.key).sort(qo);return new Map(e.map((t,s)=>{let o=Math.floor(s/R.length)%et.length;return[t,et[o][s%R.length]]}))},qo=(r,e)=>r===e?0:r<e?-1:1;var Ce=(r,e,t)=>{let s=r<0?e.lost_share:e.saved_share;return h(s,{percent:Z(Math.abs(r),t)})},Zo=({costSavings:r,costAtGridPrice:e})=>{if(!(!Number.isFinite(r)||!Number.isFinite(e))&&!(e<=0))return r/e},pe=[{at:0,hue:3,light:48,dark:62},{at:.5,hue:35,light:46,dark:68},{at:1,hue:142,light:31,dark:76}],Ir={light:85,dark:70},Xo=.7,Dr=(r,e,t)=>r+(e-r)*t,Qo=.6,Jo=(r,e)=>{let t=pe.findIndex(l=>r<=l.at);if(t<=0)return{hue:pe[0].hue,lightness:pe[0][e]};let s=pe[t-1],o=pe[t],n=(r-s.at)/(o.at-s.at),a=t===1?n:n**Qo;return{hue:Dr(s.hue,o.hue,a),lightness:Dr(s[e],o[e],n)}},Nr=.05,P=r=>Math.round(r*10)/10,tt=(r,{dark:e=!1,weight:t=1}={})=>{let s=e?"dark":"light",{hue:o,lightness:n}=Jo(Math.min(1,Math.max(0,r)),s),a=Ir[s]*t**Xo;return{text:`hsl(${P(o)}, ${P(a)}%, ${P(n)}%)`,edge:`hsla(${P(o)}, ${P(Ir[s])}%, ${P(n)}%, ${P(t)})`}},Fe=(r,{dark:e=!1}={})=>{let t=o=>Math.max(0,o?.costAtGridPrice??0),s=Math.max(0,...(r??[]).map(t));return o=>{let n=Zo(o??{});if(n===void 0||s<=0)return;let a=Math.min(1,t(o)/s),l=a*(1+Nr)/(a+Nr);return{rate:n,...tt(n,{dark:e,weight:l})}}};var Br="hea-device-costs-card",Wr=`${Br}-editor`,Lr={variable:"--error-color",fallback:"#db4437"},en={variable:"--secondary-text-color",fallback:"#727272"},tn="earlier-period",rn=["auto","vertical","horizontal"],sn="paid",rt="saved",Mr="before",on=30,nn=46,an=64,ln=240,cn=24,dn=12,hn=2,un=10,pn=300,mn=120,_n="40vw",fn={left:8,right:16,top:8,bottom:28,containLabel:!0},Hr=1.5,Gr=.8,Pr=.45,jr=.22,gn=/:(?:paid|saved|before)$/,yn={gain:{variable:"--success-color",fallback:"#4caf50"},loss:{variable:"--error-color",fallback:"#db4437"}},bn=(r,e,t,s,o,n,a)=>{let l=document.createElement("div");if(l.append(Ae(e),M(s.paid,u(r.actualCost,t))),!a){let d=x(r.costSavings,t);l.append(M(r.costSavings<0?s.lost:s.saved,u(r.costSavings,t),d?o(d):void 0),M(s.would_have_paid,u(r.costAtGridPrice,t)));let p=vn(n,t,s);p&&l.append(p)}let i=wn(r,t,s,o);i&&l.append(i);let c=xn(r,t,s);return c&&l.append(c),l},vn=(r,e,t)=>{if(!r)return;let s=document.createElement("div");return s.style.marginTop="4px",s.style.color=r.text,s.textContent=Ce(r.rate,t,e),s},wn=(r,e,t,s)=>{let o=r.before?.actualCost;if(!Number.isFinite(o)||!Number.isFinite(r.actualCost))return;let n=r.actualCost-o,a=V("actualCost",n,e);return M(t.change,h(t.compared,{change:Y(n,e),before:u(o,e)}),a?s(a):void 0)},xn=({costFloor:r,costCeiling:e},t,s)=>{if(![r,e].every(n=>Number.isFinite(n)))return;let o=document.createElement("div");return o.style.marginTop="4px",o.style.opacity="0.75",o.textContent=h(s.range_device,{range:q([r,e],t)}),o},st=class extends F{static titleKey="title_device_costs";static narrowQuery=D;static getConfigElement(){return document.createElement(Wr)}_isEmpty(){return this._ranked().every(e=>!e.costAtGridPrice&&!e.actualCost)}_caption(e){let t=super._caption(e);return this._isEmpty()?t:`${t}<div class="hint">${this._labels.device_costs_note}</div>`}_ranked(){return Te(this._result?.devices??[],this._labels).sort((e,t)=>t.actualCost-e.actualCost||e.name.localeCompare(t.name))}_colourFor(e){if(e.untracked)return this._colour(ee);let t=e.residualOf??e.key;return this._colours().get(t)??R[0]}_colours(){return te(w(this._hass))}_verdicts(){return Fe(this._ranked(),{dark:J(this)})}_sideways(){let e=this._config?.layout;return e==="horizontal"?!0:e==="vertical"?!1:this._isNarrow()}_comparing(){return this._ranked().some(e=>e.before)}_series(){let e=this._sideways()?this._sidewaysSeries():this._standingSeries();return fe(this._result?.gridOnly?e.filter(({id:t})=>t!==rt&&!t.endsWith(`:${rt}`)):e)}_sidewaysSeries(){let e=this._ranked(),t=this._colour(Lr),s=this._labels,o=n=>this._colourFor(n);return[{id:sn,name:s.paid,type:"bar",stack:"cost",data:e.map(n=>({value:n.actualCost,itemStyle:{color:N(o(n),Gr)}}))},{id:rt,name:s.saved,type:"bar",stack:"cost",data:e.map(n=>{let a=n.costSavings<0?t:o(n);return{value:n.costSavings,itemStyle:{color:N(a,jr),borderColor:a,borderWidth:Hr}}})},...this._comparing()?[{id:Mr,name:s.compared_series,type:"bar",stack:"earlier",data:e.map(n=>({value:n.before?n.before.actualCost:null,itemStyle:{color:N(o(n),Pr)}}))}]:[]]}_standingSeries(){let e=this._colour(Lr);return this._ranked().flatMap(t=>{let s=this._colourFor(t),o=t.costSavings<0?e:s,n=t.name;return[{id:`${t.key}:paid`,name:n,type:"bar",stack:t.key,itemStyle:{color:N(s,Gr)},data:[t.actualCost]},{id:`${t.key}:saved`,name:n,type:"bar",stack:t.key,itemStyle:{color:N(o,jr),borderColor:o,borderWidth:Hr},data:[t.costSavings]},...t.before?[{id:`${t.key}:before`,name:n,type:"bar",stack:`${t.key}:before`,itemStyle:{color:N(s,Pr)},data:[t.before.actualCost]}]:[]]})}_tooltipFor({seriesId:e,dataIndex:t},s){let o=this._ranked(),n=this._sideways()?o[t]:o.find(a=>a.key===String(e??"").replace(gn,""));return n?bn(n,n.name,s,this._labels,a=>this._colour(yn[a]),this._verdicts()(n),this._result?.gridOnly):void 0}_earlierKey(){if(!this._comparing())return[];let e=this._labels.compared_series,t={color:this._colour(en)};return this._sideways()?[{id:Mr,name:e,itemStyle:t}]:[{id:tn,secondaryIds:this._ranked().filter(s=>s.before).map(s=>`${s.key}:before`),name:e,itemStyle:t}]}_chartHeight(){if(this._sideways()){let t=this._ranked().length,s=this._comparing()?nn:on;return`${Math.max(ln,an+t*s)}px`}let e=pn+this._legendHeight();return`clamp(${e}px, ${_n}, ${e+mn}px)`}_legendHeight(){let e=Math.min(this._ranked().length,un)+this._earlierKey().length;return Math.ceil(e/hn)*cn+dn}_options(e){return this._sideways()?this._sidewaysOptions(e):this._standingOptions(e)}_sidewaysOptions(e){let t=this._earlierKey();return{xAxis:{type:"value",name:ce(e),axisLabel:{formatter:s=>le(s,e),hideOverlap:!0}},yAxis:{type:"category",data:this._ranked().map(s=>s.name),inverse:!0},grid:fn,tooltip:{trigger:"item",formatter:s=>this._tooltipFor(s,e)},...t.length?{legend:{show:!0,type:"custom",data:t}}:{}}}_standingOptions(e){return{xAxis:{type:"category",data:[de(this._period,e)]},yAxis:{type:"value",name:ce(e),nameGap:2,nameTextStyle:{align:"left"},axisLabel:{formatter:t=>le(t,e),hideOverlap:!0}},tooltip:{trigger:"item",formatter:t=>this._tooltipFor(t,e)},legend:{show:!0,type:"custom",data:[...this._ranked().map(t=>({id:`${t.key}:paid`,secondaryIds:[`${t.key}:saved`,...t.before?[`${t.key}:before`]:[]],name:t.name,itemStyle:{color:this._colourFor(t)}})),...this._earlierKey()]}}}},ot=class extends f{_extraSchema(){return[{name:"layout",selector:{select:{mode:"dropdown",options:rn}}}]}},kn=()=>{b(Wr,ot),y(Br,st,{name:"Home Energy Advisor: Device costs (chart)",description:"What each device cost over the selected period, dearest first."})};kn();var at=`${Ee}
  /*
   * A table too wide for the card scrolls sideways - and said so nowhere, which
   * on a phone means the Saved and Rate columns simply do not exist as far as
   * the reader is concerned (HEA-103).
   *
   * Shadows at the edges, drawn only while there is something past them: the
   * two local-attachment gradients are painted in the content's own
   * coordinates and so slide away as it scrolls, uncovering the fixed shadows
   * beneath. Reaching the end hides that end's shadow, and a table that fits
   * shows neither - which is why this is CSS rather than a cue we would have
   * to remember to turn off.
   */
  .scroll {
    overflow-x: auto;
    background:
      linear-gradient(to right, var(--card-background-color, #fff), transparent) 0 0 / 32px 100% no-repeat local,
      linear-gradient(to left, var(--card-background-color, #fff), transparent) 100% 0 / 32px 100% no-repeat local,
      radial-gradient(farthest-side at 0 50%, rgba(0, 0, 0, 0.18), transparent) 0 0 / 12px 100% no-repeat scroll,
      radial-gradient(farthest-side at 100% 50%, rgba(0, 0, 0, 0.18), transparent) 100% 0 / 12px 100% no-repeat scroll;
  }
  /*
   * A figure carrying something extra, shown on hover, focus or tap (HEA-198).
   *
   * The focus rule is what makes it reachable at all on a touch screen and by
   * keyboard, so it is not decoration beside the hover one - it is the half that
   * works where most dashboards are read. The outline is left to the browser.
   *
   * Note for anyone editing this: a CSS comment here cannot quote a selector in
   * backticks, because this whole block is a template literal and a backtick
   * ends it. That mistake parsed as a syntax error in the module, not as CSS.
   */
  .reveal {
    position: relative;
    cursor: help;
    text-decoration: underline dotted
      var(--secondary-text-color, rgba(0, 0, 0, 0.54));
    text-underline-offset: 3px;
  }
  /*
   * Out of the layout entirely, which is the whole point: revealing this inline
   * widened the cell and reflowed the table, so every column jumped as the
   * pointer moved across it.
   *
   * It opens sideways and stays inside the row's own height. The table scrolls
   * horizontally, and setting one overflow axis to auto makes the other compute
   * to auto as well - so anything reaching above or below a row is clipped by
   * that container, however a tooltip would normally behave.
   */
  .revealed {
    display: none;
    position: absolute;
    right: 100%;
    top: 50%;
    transform: translateY(-50%);
    z-index: 2;
    margin-right: 8px;
    padding: 2px 8px;
    border-radius: 4px;
    white-space: nowrap;
    background: var(--card-background-color, #fff);
    box-shadow: 0 1px 6px rgba(0, 0, 0, 0.3);
    color: var(--secondary-text-color);
    font-size: 0.85em;
    font-weight: normal;
    font-variant-numeric: tabular-nums;
  }
  .reveal:hover .revealed,
  .reveal:focus .revealed,
  .reveal:focus-within .revealed {
    display: inline;
  }
  table { width: 100%; border-collapse: collapse; font-size: 0.95em; }
  th, td { padding: 6px 8px; text-align: right; white-space: nowrap; }
  th:first-child, td:first-child { text-align: left; white-space: normal; }
  /* Room for the verdict band, so it sits beside the name rather than under
     the first letter of it (HEA-106). On the head row, which carries no band,
     it keeps the heading aligned with the names beneath. */
  thead th:first-child, tbody th:first-child, tfoot th:first-child {
    padding-left: 14px;
  }
  /* A device that sits inside another one, indented under the row above it,
     one step further for each level it is nested (HEA-218). Added to the
     verdict band's own padding rather than replacing it, so the band stays
     where it is on every row and only the name moves (HEA-153). */
  tbody th.inside { padding-left: calc(14px + 16px * var(--depth, 1)); }
  /* A circuit's own meter, which contains the rows under it. Weighted like the
     totals line it behaves like, so a reader can see it is a subtotal and not
     another device competing with its own children. */
  tbody tr.subtotal th, tbody tr.subtotal td { font-weight: 500; }
  /* A figure that is not money anyone paid - the comparison, the money not
     received - read as context beside the figures that moved (ADR-0029). */
  td.muted { color: var(--secondary-text-color); }
  /*
   * A device name gets its own line on a phone. Wrapping it saves width the
   * table does not need - it already scrolls sideways - and spends height it
   * has none of: "Untracked Energy Devices" broke over three lines, making
   * every row 74px and the table 1461px on a 412px screen (HEA-103).
   */
  @media (max-width: 767px) {
    th:first-child, td:first-child { white-space: nowrap; }
  }
  thead th {
    color: var(--secondary-text-color);
    font-weight: 400;
    font-size: 0.85em;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    border-bottom: 1px solid var(--divider-color, #e0e0e0);
  }
  thead .unit { text-transform: none; letter-spacing: 0; }
  tbody td { border-bottom: 1px solid var(--divider-color, #e0e0e0); }
  tbody tr:last-child td { border-bottom: none; }
  tfoot th, tfoot td {
    font-weight: 500;
    border-top: 2px solid var(--divider-color, #e0e0e0);
  }
`,En=(r,e,t,s)=>(r==="costSavings"?x(t,s):V(e,t,s))??"",nt=({classes:r=[],styles:e=[]})=>{let t=r.filter(Boolean),s=e.filter(Boolean);return(t.length?` class="${t.join(" ")}"`:"")+(s.length?` style="${s.join("; ")}"`:"")},Ur=r=>r?`box-shadow: inset ${Sn} 0 0 ${r.edge}`:"",Sn="4px",j=class extends O{static columns=[];static sorts={};static defaultSort="";static cardStyle=at;setConfig(e){let{sorts:t}=this.constructor;if(e.sort_by!==void 0&&!(e.sort_by in t))throw new Error(`\`sort_by\` must be one of: ${Object.keys(t).join(", ")}`);super.setConfig(e)}getCardSize(){return 3+Math.ceil((this._result?.devices.length??3)/2)}_columns(){return this.constructor.columns}_summedColumns(){return this._columns()}_body(e){let t=this._columns(),s=this._verdictScale();return`
      <div class="scroll">
        <table>
          <thead><tr>${t.map(o=>this._heading(o,e)).join("")}</tr></thead>
          <tbody>${this._ranked().map(({device:o,depth:n})=>this._row(o,e,s,n)).join("")}</tbody>
          <tfoot>${this._total(e,s)}</tfoot>
        </table>
      </div>`}_verdictScale(){if(this._columns().some(e=>e.carriesVerdict))return Fe(this._result?.devices??[],{dark:J(this)})}_heading({label:e},t){let s=this._labels;if(typeof e!="function")return`<th>${Se(e)}${s[e]}</th>`;let{text:o,unit:n}=e(t,s);return`<th>${o} <span class="unit">${k(n)}</span></th>`}_rank(e){let{sorts:t,defaultSort:s}=this.constructor,{field:o}=t[this._config?.sort_by??s];return[...e].sort((n,a)=>a[o]-n[o]||n.name.localeCompare(a.name))}_ranked(){return Rr(this._result?.devices??[],this._labels,e=>this._rank(e))}_row(e,t,s,o){return`<tr${e.subtotal?' class="subtotal"':""}>${this._columns().map(a=>this._cell(a,e,t,s?.(e),o)).join("")}</tr>`}_cell(e,t,s,o,n){let{field:a,derive:l,format:i,reveal:c}=e;if(!i)return`<th scope="row"${nt({classes:[n?"inside":""],styles:[n?`--depth: ${n}`:"",Ur(o)]})}>${k(t.name)}</th>`;let d=l?l(t):t[a],p=this._revealed(i(d,s),c?.(t,s,this._labels));return`<td${this._figureAttributes(e,d,o,s)}>${p}</td>`}_figureAttributes({field:e,tone:t,muted:s,carriesVerdict:o},n,a,l){let i=o?this._verdictOn(a,l):null;return nt({classes:[En(e,t,n,l),s?"muted":""],styles:[i?.style]})+(i?` title="${k(i.title)}"`:"")}_revealed(e,t){return t?`<span class="reveal" tabindex="0" aria-label="${k(t.label)}">${e}<span class="revealed" aria-hidden="true">${k(t.text)}</span></span>`:e}_total(e,t){let s=this._sumOfShown(),o=t?.(s);return`<tr>${this._columns().map(a=>{let{field:l,derive:i,format:c}=a;if(!c)return`<th scope="row"${nt({styles:[Ur(o)]})}>${this._labels.total}</th>`;let d=i?i(s):s[l];return`<td${this._figureAttributes(a,d,o,e)}>${c(d,e)}</td>`}).join("")}</tr>`}_verdictOn(e,t){return e?{style:`color: ${e.text}`,title:Ce(e.rate,this._labels,t)}:null}_sumOfShown(){let e=[...new Set(this._summedColumns().flatMap(({field:a,fields:l,derive:i,format:c})=>c?i?l??[]:a?[a]:[]:[]))],t=Te(this._result?.devices??[],this._labels),s=Object.fromEntries(this._summedColumns().flatMap(({fields:a,field:l,readField:i})=>i?(a??[l]).map(c=>[c,i]):[])),o=a=>t.reduce((l,i)=>{for(let c of e){let d=a(i);l[c]+=s[c]?s[c](d,c):d[c]}return l},Object.fromEntries(e.map(l=>[l,0]))),n=o(a=>a);return t.length>0&&t.every(a=>a.before)&&(n.before=o(a=>a.before)),n}},Re=(r,e)=>[{name:"sort_by",selector:{select:{mode:"dropdown",options:Object.entries(r).map(([t,{label:s}])=>({value:t,label:e[s]}))}}}];var zr="hea-devices-card",Kr=`${zr}-editor`,An=({actualCost:r,energyUsed:e})=>e>0?r/e:void 0,Yr=r=>Object.values(L).every(e=>e in(r.statistics??{})),Vr=r=>({field:r,fields:[r],derive:e=>!e.statistics||he(e)?e[r]:void 0}),qr={...Vr("costAtGridPrice"),key:"would_have_paid",label:"would_have_paid",format:u,muted:!0},Zr={...Vr("costSavings"),key:"saved",label:"saved",format:u},re={key:"range",fields:["costFloor","costCeiling"],derive:({costFloor:r,costCeiling:e})=>[r,e],label:"range_column",format:q,readField:(r,e)=>Number.isFinite(r[e])?r[e]:r.actualCost},Xr={key:"change",fields:["actualCost"],derive:({actualCost:r,before:e})=>e&&Number.isFinite(r)&&Number.isFinite(e.actualCost)?r-e.actualCost:void 0,label:"change",format:Y,tone:"actualCost"},Ie={field:"actualCost",label:"paid",format:u,carriesVerdict:!0,reveal:(r,e)=>{if(!Yr(r)||!re.fields.every(s=>Number.isFinite(r[s])))return null;let t=q(re.derive(r),e);return{text:t,label:`${u(r.actualCost,e)} (${t})`}}},it={key:"could_have_earned",field:"forgoneExport",label:"forgone_column",format:u,muted:!0},lt=[{field:"name",label:"device"},{key:"energy",field:"energyUsed",label:"energy",format:v},Ie,Xr,re,qr,Zr,it,{key:"rate",derive:An,label:(r,e)=>({text:e.rate,unit:xe(r)}),format:ke}],Qr=lt.filter(r=>r.key),Jr={actual_cost:{field:"actualCost",label:"paid"},cost_at_grid_price:{field:"costAtGridPrice",label:"would_have_paid"},cost_savings:{field:"costSavings",label:"saved"},energy_used:{field:"energyUsed",label:"energy_used"}},ct=class extends j{static titleKey="title_devices";static columns=lt;static sorts=Jr;static defaultSort="actual_cost";static narrowQuery=D;static cardStyle=`${j.cardStyle}
    .disclosure {
      margin-top: var(--hea-space-m);
      color: var(--secondary-text-color);
      font-size: 0.8em;
    }
  `;static getConfigElement(){return document.createElement(Kr)}setConfig(e){let t=e.hide_columns,s=Qr.map(o=>o.key);if(t!==void 0&&(!Array.isArray(t)||t.some(o=>!s.includes(o))))throw new Error(`\`hide_columns\` must be a list of: ${s.join(", ")}`);super.setConfig(e)}_hidden(){return new Set(this._config?.hide_columns??[])}_columns(){let e=this._hidden();return this._fillable().filter(t=>!e.has(t.key))}_summedColumns(){return this._fillable()}_fillable(){let e=this._rangeAsColumn(),t=new Set;e||t.add(re),this._showsForgone()||t.add(it),this._hasComparison()||t.add(Xr);let s=!!this._result?.gridOnly;return s&&(t.add(qr),t.add(Zr)),lt.filter(o=>!t.has(o)).map(o=>{if(o!==Ie)return o;let n=e?{...Ie,reveal:void 0}:Ie;return s?{...n,carriesVerdict:!1}:n})}_rangeAsColumn(){if(this._hidden().has(re.key))return!1;let e=this._config?.range;return(e==="column"||e!=="rollover"&&!this._isNarrow())&&this._hasEveryBound()}_showsForgone(){return this._hasForgone()&&!this._isNarrow()}_hasComparison(){return(this._result?.devices??[]).some(e=>e.before)}_hasForgone(){return(this._result?.devices??[]).some(e=>(e.forgoneExport??0)>0)}_hasEveryBound(){let e=(this._result?.devices??[]).filter(Yr);return e.length>0&&e.every(t=>re.fields.every(s=>Number.isFinite(t[s])))}_body(e){return`${super._body(e)}${this._disclosure(e)}`}_disclosure(e){let t=[this._rangeDisclosure(e),this._forgoneNote()].filter(Boolean);return t.length?`<div class="disclosure">${t.join(" ")}</div>`:""}_forgoneNote(){return!this._hasForgone()||this._hidden().has(it.key)?"":this._showsForgone()?this._labels.forgone_note:this._labels.forgone_hidden_note}_rangeDisclosure(e){if(this._hasEveryBound())return this._rangeNote();let t=this._result?.wholeHome;if(!t)return"";let s=q([t.costFloor,t.costCeiling],e);return h(this._labels.range_whole_home,{range:s})}_rangeNote(){return this._rangeAsColumn()?this._labels.range_note:this._labels.range_note_rollover}},dt=class extends f{_extraSchema(){let e=E(this._hass);return[...Re(Jr,e),{name:"range",selector:{select:{mode:"dropdown",options:[{value:"auto",label:e.editor_range_auto},{value:"rollover",label:e.editor_range_rollover},{value:"column",label:e.editor_range_column}]}}},{name:"hide_columns",selector:{select:{multiple:!0,mode:"list",options:Qr.map(({key:t,label:s})=>({value:t,label:e[typeof s=="function"?"rate":s]}))}}}]}},$n=()=>{b(Kr,dt),y(zr,ct,{name:"Home Energy Advisor: Devices",description:"Every tracked device over the selected period, ordered by what it cost."})};$n();var me="household",se=Object.freeze({source:0,household:1,floor:2,area:3,device:4}),es=Object.freeze({cost:{field:"actualCost",sources:null},energy:{field:"energyUsed",sources:[{id:"grid",field:"energyFromGrid",variable:"--energy-grid-consumption-color",fallback:"#488fc2"},{id:"generation",field:"energyFromGeneration",variable:"--energy-solar-color",fallback:"#ff9800"},{id:"battery",field:"energyFromBattery",variable:"--energy-battery-out-color",fallback:"#4db6ac"}]}}),On=r=>{let e=te(r);return t=>t.untracked?ee.fallback:e.get(t.key)??R[0]},Tn=({fallback:r})=>r,os=(r,e,{metric:t="cost",colour:s=Tn,deviceColour:o=On(r),groupByFloor:n=!0,groupByArea:a=!0}={})=>{let{field:l,sources:i}=es[t]??es.cost,c=Cn(r,l).filter(g=>g.value>0);if(c.length===0)return{nodes:[],links:[]};let d=c.reduce((g,ne)=>g+ne.value,0),p=Rn(c,{groupByFloor:n,groupByArea:a}),m=In(c,e,o),_=Dn(i,r.filter(g=>g[l]>0),e,s);return{nodes:[..._,{id:me,label:e.household,value:d,index:se.household},...p.nodes,...m.nodes],links:[..._.map(g=>({source:g.id,target:me,value:g.value})),...p.links,...m.links]}},Cn=(r,e)=>{let t=new Map(r.map(a=>[a.key,a])),s=new Map,o=[];for(let a of r){let l=Fn(a,t);l?s.has(l.key)?s.get(l.key).push(a):s.set(l.key,[a]):o.push(a)}let n=a=>{let l=Math.max(a[e]??0,0),i=(s.get(a.key)??[]).map(n).filter(c=>c.value>0);return{device:a,own:l,inside:i,value:i.reduce((c,d)=>c+d.value,l)}};return o.map(n)},Fn=(r,e)=>{let t=e.get(r.upstream);if(!t)return null;let s=new Set;for(let o=t;o;o=e.get(o.upstream)){if(o.key===r.key)return null;if(s.has(o.key))break;s.add(o.key)}return t},Rn=(r,{groupByFloor:e,groupByArea:t})=>{let s=new Map,o=new Map,n=[];return r.forEach(({device:a,value:l})=>{let i=e&&a.floorId?ts(s,a.floorId,a.floorName):null,c=t&&a.areaId?ts(o,a.areaId,a.areaName):null;i&&(i.value+=l),c&&(c.value+=l,c.floorId??=i?.id??null),n.push({source:Nn(c,i),target:B(a),value:l})}),{nodes:[...ss(s,"floor_",se.floor),...ss(o,"area_",se.area)],links:[...Ln(s,o),...n]}},In=(r,e,t)=>{let s=se.device+ns(r),o=[],n=[],a=(l,i)=>{let{device:c,own:d,inside:p,value:m}=l,_=p.length>0;if(o.push({id:B(c),label:c.name,value:m,index:_?se.device+i:s,color:t(c),...rs(c)}),!!_&&(p.forEach(g=>{n.push({source:B(c),target:B(g.device),value:g.value}),a(g,i+1)}),d>0)){let g=Je(c,e);o.push({id:B(g),label:g.name,value:d,index:s,color:t(c),...rs(c)}),n.push({source:B(c),target:B(g),value:d})}};return r.forEach(l=>a(l,0)),{nodes:o,links:n}},ns=r=>r.reduce((e,t)=>t.inside.length>0?Math.max(e,1+ns(t.inside)):e,0),B=r=>`device_${r.key}`,Dn=(r,e,t,s)=>(r??[]).map(o=>({id:`source_${o.id}`,label:t[o.id],value:e.reduce((n,a)=>n+(a[o.field]??0),0),index:se.source,color:s(o)})).filter(o=>o.value>0),ts=(r,e,t)=>(r.has(e)||r.set(e,{id:e,name:t||e,value:0}),r.get(e)),Nn=(r,e)=>r?`area_${r.id}`:e?`floor_${e.id}`:me,rs=r=>{let e=r.statistics?.actual_cost;return e?{entityId:e}:{}},ss=(r,e,t)=>[...r.values()].map(s=>({id:`${e}${s.id}`,label:s.name,value:s.value,index:t})),Ln=(r,e)=>[...[...r.values()].map(t=>({source:me,target:`floor_${t.id}`,value:t.value})),...[...e.values()].map(t=>({source:t.floorId?`floor_${t.floorId}`:me,target:`area_${t.id}`,value:t.value}))];var as="hea-distribution-card",is=`${as}-editor`,_e={cost:{titleKey:"title_distribution",emptyKey:"no_cost_in_period",format:u},energy:{titleKey:"title_distribution_energy",emptyKey:"no_energy_in_period",format:v}},Mn="400px",Hn=88,Gn=240,Pn=["auto","horizontal","vertical"],ht=Object.freeze({group_by_floor:!0,group_by_area:!0}),ut=class extends F{static titleKey="title_distribution";static chartTag="ha-sankey-chart";static bearingCard={type:"energy-sankey"};static narrowQuery=D;static cardStyle=`
    ha-sankey-chart { display: block; min-height: 240px; }
  `;static getConfigElement(){return document.createElement(is)}_isEmpty(){return this._layout().nodes.length===0}_verticalHeight({nodes:e}){let t=new Set(e.map(s=>s.index)).size;return`${Math.max(Gn,t*Hn)}px`}_metric(){return _e[this._config?.metric]?this._config.metric:"cost"}_titleKey(){return _e[this._metric()].titleKey}_emptyKey(){return _e[this._metric()].emptyKey}_layout(){let e=te(w(this._hass));return os(this._result?.devices??[],this._labels,{metric:this._metric(),groupByFloor:this._config?.group_by_floor??ht.group_by_floor,groupByArea:this._config?.group_by_area??ht.group_by_area,colour:t=>this._colour(t),deviceColour:t=>t.untracked?this._colour(ee):e.get(t.key)??R[0]})}_chartMarkup(){return"<ha-sankey-chart></ha-sankey-chart>"}_draw(e){e.data=this._layout(),e.vertical=this._isVertical(),e.style.height=this._isVertical()?this._verticalHeight(e.data):Mn;let t=this._chartLocale(),{format:s}=_e[this._metric()];e.valueFormatter=o=>s(o,t),this.toggleAttribute("data-vertical",e.vertical)}_isVertical(){let e=this._config?.layout;return e==="vertical"?!0:e==="horizontal"?!1:this._isNarrow()}},pt=class extends f{_extraSchema(){return[{name:"metric",selector:{select:{mode:"dropdown",options:Object.keys(_e)}}},{name:"layout",selector:{select:{mode:"dropdown",options:Pn}}},{name:"group_by_floor",selector:{boolean:{}}},{name:"group_by_area",selector:{boolean:{}}}]}setConfig(e){super.setConfig({...ht,...e})}},jn=()=>{b(is,pt),y(as,ut,{name:"Home Energy Advisor: Cost distribution",description:"Where the period's cost went, by floor, room, circuit and device."})};jn();var ls="hea-filter-card",cs=`${ls}-editor`,Bn=[{kind:"area",label:"filter_rooms",id:"areaId",name:"areaName"},{kind:"floor",label:"filter_floors",id:"floorId",name:"floorName"}],W=({kind:r,id:e})=>`${r}:${e??""}`,Wn=r=>{let[e,t]=[r.slice(0,r.indexOf(":")),r.slice(r.indexOf(":")+1)];return{kind:e,id:t===""?null:t}},mt=class extends HTMLElement{constructor(){super(),this.attachShadow({mode:"open"})}setConfig(e){this._config=e,this._render()}set hass(e){this._hass=e,$(e).then(()=>this._renderIfChanged()),this._renderIfChanged()}getCardSize(){return 1}static getConfigElement(){return document.createElement(cs)}connectedCallback(){this._render(),this._unfilter??=be(this._config?.collection_key,()=>this._renderIfChanged())}_signature(){return JSON.stringify([this._allDevices().map(e=>[e.key,e.name,e.areaId,e.areaName,e.floorId,e.floorName,e.labels]),W(ae(this._config?.collection_key)),this._labels.filter_rooms])}_renderIfChanged(){this._signature()!==this._drawn&&this._render()}disconnectedCallback(){this._unfilter?.(),this._unfilter=null}get _labels(){return E(this._hass)}_devices(){return w(this._hass).filter(e=>!e.untracked)}_allDevices(){return w(this._hass)}_optionsFor({kind:e,id:t,name:s},o){let n=new Map,a=!1;for(let i of o)i[t]?n.set(i[t],i[s]??i[t]):a=!0;let l=[...n.entries()].map(([i,c])=>({value:W({kind:e,id:i}),text:c})).sort((i,c)=>i.text.localeCompare(c.text));return a&&l.push({value:W({kind:e,id:null}),text:this._labels.filter_unfiled}),l}_labelOptions(e){let t=Rt(this._hass);return[...new Set(e.flatMap(o=>o.labels??[]))].map(o=>({value:W({kind:"label",id:o}),text:t[o]??o})).sort((o,n)=>o.text.localeCompare(n.text))}_deviceOptions(){return this._allDevices().map(e=>({value:W({kind:"device",id:e.key}),text:e.name})).sort((e,t)=>e.text.localeCompare(t.text))}_groups(){let e=this._devices(),t=Bn.map(o=>({label:this._labels[o.label],options:this._optionsFor(o,e)})),s=this._labelOptions(e);return s.length&&t.push({label:this._labels.filter_labels,options:s}),t.push({label:this._labels.filter_devices,options:this._deviceOptions()}),t.filter(o=>o.options.length>0)}_render(){let e=this._labels,t=this._devices();this._drawn=this._signature();let s=t.length?this._control(e):`<p class="message">${e.no_devices}</p>`;this.shadowRoot.innerHTML=`
      <style>
        /*
         * Matching Home Assistant's own energy-date-selection card, which this
         * is meant to stand beside: it fills its grid cell and centres its one
         * row, so a card of a different height next to it leaves the two
         * controls sitting on different lines (HEA-95).
         */
        ha-card {
          height: 100%;
          display: flex;
          flex-direction: column;
          justify-content: center;
        }
        /*
         * 4px of vertical padding around a 48px row, which is exactly the
         * energy-date-selection card beside it: 56px overall.
         *
         * Height is not cosmetic here. A horizontal stack stretches its cards
         * to the tallest of them, so a taller filter card raises the whole
         * footer and pushes the period picker's trigger down with it. Home
         * Assistant decides which way that picker's calendar opens by measuring
         * whether it fits above, and at a 639px viewport the margin is two
         * pixels - so 16px of padding here was enough to make the calendar open
         * downwards off the screen (HEA-115).
         */
        .body {
          box-sizing: border-box;
          min-height: 56px;
          padding: 4px 16px;
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .label {
          color: var(--secondary-text-color);
          font-size: 0.85em;
          text-transform: uppercase;
          letter-spacing: 0.04em;
        }
        select {
          flex: 1 1 auto;
          min-width: 0;
          padding: 8px;
          color: var(--primary-text-color);
          background: var(--card-background-color, transparent);
          border: 1px solid var(--divider-color, #e0e0e0);
          border-radius: var(--ha-border-radius-small, 4px);
          font: inherit;
        }
        .message { margin: 0; padding: 16px; color: var(--secondary-text-color); }
      </style>
      <ha-card>${s}</ha-card>
    `;let o=this.shadowRoot.querySelector("select");o&&(o.value=W(ae(this._config?.collection_key)),o.addEventListener("change",()=>Nt(this._config?.collection_key,Wn(o.value))))}_control(e){let t=this._groups().map(s=>`<optgroup label="${k(s.label)}">${s.options.map(o=>`<option value="${k(o.value)}">${k(o.text)}</option>`).join("")}</optgroup>`).join("");return`<div class="body">
      <span class="label">${e.title_filter}</span>
      <select>
        <option value="${W({kind:"all",id:null})}">${k(e.filter_everything)}</option>
        ${t}
      </select>
    </div>`}},_t=class extends f{},Un=()=>{b(cs,_t),y(ls,mt,{name:"Home Energy Advisor: Filter",description:"Narrow every Home Energy Advisor card on the page to a room, a floor, a label or one device."})};Un();var ds="hea-installation-card",hs=`${ds}-editor`,zn=[{key:"generationSaved",label:"generation_saved"},{key:"batterySaved",label:"battery_saved"},{key:"exportsEarned",label:"exports_earned"}],ft=class extends O{static titleKey="title_installation";static cardStyle=`
    .parts { display: flex; flex-direction: column; gap: var(--hea-space-s); }
    .part, .total {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: var(--hea-space-m);
    }
    .label { color: var(--secondary-text-color); }
    .value { color: var(--primary-text-color); white-space: nowrap; }
    .total {
      margin-top: var(--hea-space-s);
      padding-top: var(--hea-space-s);
      border-top: 1px solid var(--divider-color);
      font-weight: 500;
    }
    .total .value { font-size: 1.4em; }
  `;static getConfigElement(){return document.createElement(hs)}getCardSize(){return 4}async _fetch(){if(!this._hass||!this._period)return;let e=++this._request;await $(this._hass);let t=H(this._hass);if(!ue(this._hass,t)){this._state="empty",this._render();return}try{let s={...fr(t,w(this._hass)),exportsEarned:await this._exportStatistics()},o=await this._hass.callWS({type:"recorder/statistics_during_period",start_time:this._period.start.toISOString(),end_time:this._period.end.toISOString(),statistic_ids:yr(s),period:C(this._period),types:["change"]});if(e!==this._request)return;this._earned=br(o,s,this._period),this._state="ready"}catch(s){if(e!==this._request)return;this._state="error",console.error(`${this.localName}: could not load statistics`,s)}this._render()}async _exportStatistics(){try{let[e,t]=await Promise.all([this._hass.callWS({type:"energy/get_prefs"}),this._hass.callWS({type:"energy/info"})]);return gr(e,t)}catch{return[]}}_content(e){return this._state==="empty"?`<p class="message">${this._labels.no_installation}</p>`:super._content(e)}_body(e){let t=this._earned;return`
      <div class="parts">
        ${zn.filter(({key:o})=>t?.[o]!==void 0).map(({key:o,label:n})=>this._line("part",o,this._labels[n],e)).join("")}
        ${this._line("total","total",this._labels.total,e)}
      </div>
      <div class="hint">${this._labels.installation_note}</div>`}_line(e,t,s,o){let n=this._earned?.[t],a=x(n,o);return`
      <div class="${e}">
        <span class="label">${s}</span>
        <span class="value${a?` ${a}`:""}" data-figure="${t}">${u(n,o)}</span>
      </div>`}},gt=class extends f{},Kn=()=>{b(hs,gt),y(ds,ft,{name:"Home Energy Advisor: What your installation earned",description:"What your generation, battery and exports earned over the selected period, for the whole home."})};Kn();var fs="hea-plans-card",gs=`${fs}-editor`,Yn="home_energy_advisor/compare_plans",Vn=[{key:"energy",label:"plans_energy",group:"pay"},{key:"daily",label:"plans_daily",figure:"daily_charges",group:"pay"},{key:"demand",label:"plans_demand",figure:"demand_charges",group:"pay"},{key:"export",label:"plans_export",figure:"export_credit",group:"earn"}],qn=[{key:"pay",label:"plans_you_pay"},{key:"earn",label:"plans_you_earn"}],Zn=r=>"demand_charges"in r||!!r.demand_charge_missing,z=r=>!!(r.incomplete||r.no_price),Xn=r=>!r.follows_prices&&!!(r.rates?.import_market||r.rates?.export_market),us="grid",Qn=(r,e)=>z(r)||z(e)?(z(r)?1:0)-(z(e)?1:0):r.total-e.total,bt=class extends O{static titleKey="title_plans";static narrowQuery=D;static cardStyle=`${at}
    .flows {
      margin-bottom: var(--hea-space-m);
      color: var(--secondary-text-color);
      font-size: 0.9em;
    }
    /* What the installation saved, the period's one figure for it (HEA-306). */
    .installation {
      margin-bottom: var(--hea-space-m);
    }
    /* As wide as the figures, not the card: spread across a full-width tab, a
       plan's figures sat too far apart to read across (HEA-280). The wrapper
       hugs the table too, so its scroll shadows sit at the table's own edges. */
    .scroll { width: fit-content; max-width: 100%; }
    /* A table that reads as one: bordered, its head shaded, a rule wherever a
       group of columns starts, so the figures never run into the notes below. */
    .plans {
      width: auto;
      font-variant-numeric: tabular-nums;
      border: 1px solid var(--divider-color, #e0e0e0);
    }
    .plans th, .plans td { padding-inline: 12px; }
    /* Heads in the main text colour and a heavier weight, so the table's shape
       reads at a glance (HEA-296). */
    .plans thead th {
      background: var(--secondary-background-color);
      color: var(--primary-text-color);
      font-weight: 500;
    }
    .plans thead tr.groups th { border-bottom: none; text-align: center; }
    /* One heading over two rows, so both halves sit where its figures do. */
    .plans thead tr.groups th.without, .plans thead th.without { text-align: right; }
    .plans .rule { border-left: 1px solid var(--divider-color, #e0e0e0); }
    .plans .earn {
      background: color-mix(in srgb, var(--success-color, #4caf50) 9%, transparent);
    }
    .plans thead .earn {
      background: color-mix(
        in srgb,
        var(--success-color, #4caf50) 9%,
        var(--secondary-background-color)
      );
    }
    .plans tbody td, .plans tbody th { border-bottom: none; vertical-align: top; }
    .plans tbody + tbody tr:first-child > * {
      border-top: 1px solid var(--divider-color, #e0e0e0);
    }
    .plans tbody th { font-weight: 500; color: var(--primary-text-color); }
    .tags { display: block; margin-top: 2px; font-weight: normal; }
    .tag {
      display: inline-block;
      margin-inline-end: var(--hea-space-s);
      padding: 0 var(--hea-space-s);
      border-radius: var(--ha-border-radius-pill, 9px);
      background: var(--secondary-background-color);
      color: var(--secondary-text-color);
      font-size: 0.8em;
    }
    /* Each badge in a colour of its own, so a plan's standing stands out:
       the theme's own colours, so a dark theme reads too (HEA-296). */
    .tag.current {
      background: color-mix(in srgb, var(--primary-color, #03a9f4) 18%, transparent);
      color: var(--primary-color, #03a9f4);
    }
    .tag.cheapest {
      background: color-mix(in srgb, var(--success-color, #4caf50) 18%, transparent);
      color: var(--success-color, #4caf50);
    }
    td.total { font-weight: 500; }
    /* On a phone a total in credit and the difference may break before their
       word, "in credit" or "cheaper" under the figure, so the last column fits
       the screen rather than running off it (HEA-314). */
    @media (max-width: 767px) {
      .plans td.total, .plans td.difference, .plans thead th:last-child {
        white-space: normal;
        min-width: 4.5em;
      }
    }
    .saves { font-size: 0.85em; }
    .saves:not(.gain):not(.loss) { color: var(--secondary-text-color); }
    tr.note td {
      padding-top: 0;
      padding-left: 14px;
      text-align: left;
      white-space: normal;
      color: var(--secondary-text-color);
      font-size: 0.85em;
    }
    td.incomplete {
      text-align: left;
      white-space: normal;
      color: var(--secondary-text-color);
    }
    /* A plan's row opens its bill (HEA-300): the whole row takes the pointer,
       and its name is the button a keyboard reaches. */
    tr.figures { cursor: pointer; }
    button.open {
      all: unset;
      cursor: pointer;
      font: inherit;
      color: inherit;
    }
    button.open:focus-visible {
      outline: 2px solid var(--primary-color, #03a9f4);
      outline-offset: 2px;
    }
    button.open::before {
      content: "\u25B8";
      display: inline-block;
      width: 1em;
      color: var(--secondary-text-color);
    }
    button.open[aria-expanded="true"]::before { content: "\u25BE"; }
    /* Context, not money: in the secondary colour unless its verdict colours
       it, never in the red or green of the figure above it. */
    .average { font-size: 0.85em; color: var(--secondary-text-color); }
    /* Allowed to wrap under the import cost, so the column stays as wide as
       its figure rather than its note. */
    td > div > .average { display: inline-block; white-space: normal; max-width: 7em; }
    tr.bill-row > td {
      padding: 0 12px 12px 14px;
      text-align: left;
      white-space: normal;
    }
    .plans .bill {
      width: auto;
      border: none;
      margin-top: var(--hea-space-xs);
      font-size: 0.9em;
    }
    .plans .bill th, .plans .bill td {
      padding: 2px 10px;
      text-align: right;
      white-space: nowrap;
      border: none;
    }
    .plans .bill th { text-align: left; font-weight: normal; }
    .plans .bill thead th {
      background: none;
      color: var(--secondary-text-color);
      font-weight: 400;
      font-size: 0.8em;
    }
    .plans .bill tr.subtotal > *, .plans .bill tr.total > * {
      font-weight: 500;
      border-top: 1px solid var(--divider-color, #e0e0e0);
    }
    /* On a phone the bill fits the three columns the table keeps, rather than
       widening the table past the screen: tighter, and an average may wrap. */
    @media (max-width: 767px) {
      tr.bill-row > td { padding: 0 4px 8px; }
      .plans .bill { font-size: 0.8em; }
      .plans .bill th, .plans .bill td { padding: 2px 5px; }
      .plans .bill .average { white-space: normal; }
    }
  `;static getConfigElement(){return document.createElement(gs)}getCardSize(){return 5}async _fetch(){if(!this._hass||!this._period)return;let e=++this._request;await $(this._hass);try{let t=await this._hass.callWS({type:Yn,start_time:this._period.start.toISOString(),end_time:this._period.end.toISOString()});if(e!==this._request)return;this._compared=t,this._state=t?.plans?.length?"ready":"empty"}catch(t){if(e!==this._request)return;this._state="error",console.error(`${this.localName}: could not compare the plans`,t)}this._render()}_content(e){return this._state==="empty"?`<p class="message">${this._labels.no_plans}</p>`:super._content(e)}_body(e){if(!this._compared?.plans)return"";let t=[...this._compared.plans].sort(Qn),s=t.filter(_=>!z(_)),o=s.find(_=>_.current),n=o?.daily_charge_missing?void 0:o,a=s.length>1?s[0]:void 0,l=!this._isNarrow();this._gridOnly=Q(this._hass);let i=t.some(Zn),c=l?Vn.filter(_=>(!this._gridOnly||_.group!=="earn")&&(i||_.key!=="demand")):[],d=l&&t.some(_=>"without_installation"in _),p=[this._compared.hours===0?this._labels.plans_no_readings:"",this._currentNote(o),o?.history_from?.length?h(this._labels.plans_current_history_from,{plans:I(new Intl.ListFormat(e.language,{type:"conjunction"}).format(o.history_from))}):"",this._labels.plans_note,this._archivedNote(),s.some(_=>_.breakdown)?this._labels.plans_open:"",l?"":this._breakdownHidden(i),s.some(Xn)?this._resolution(e):"",d&&i?this._labels.plans_demand_note:"",this._installationHint(t)].filter(Boolean),m={current:n,cheapest:a,parts:c,without:d};return`
      ${this._flows(e)}
      ${this._installation(e)}
      ${this._leftOut(e)}
      <div class="scroll">
        <table class="plans">
          <thead>${this._head(m)}</thead>
          ${t.map(_=>this._plan(_,m,e)).join("")}
        </table>
      </div>
      ${p.map(ps).join("")}`}_head({parts:e,without:t}){let s=(i,c="")=>`<th${oe(c)}>${i}</th>`,o=[s(this._labels.plans_total,"rule"),...t?[s(this._labels.plans_without,"rule without")]:[],s(this._labels.plans_vs_current)],n=[s(this._labels.plans_plan),...e.map((i,c)=>s(this._labels[i.label],this._partClasses(e,c))),...o].join("");if(!e.length)return`<tr>${n}</tr>`;let a=qn.map(i=>{let c=e.filter(p=>p.group===i.key).length;return c?`<th class="${i.key==="earn"?"rule earn":"rule"}" colspan="${c}">${this._labels[i.label]}</th>`:""}).join(""),l=t?`<th class="rule"></th><th class="rule without">${this._labels.plans_without_group}</th><th></th>`:`<th colspan="${o.length}" class="rule"></th>`;return`<tr class="groups"><th></th>${a}${l}</tr>
      <tr>${n}</tr>`}_without(e,t){if(!("without_installation"in e))return'<td class="rule"></td>';let s=u(e.without_installation,t),o=x(e.without_installation,t)?"loss":"",n=e.without_installation-e.total,a=u(Math.abs(n),t),l=x(n,t),i=l==="loss"?h(this._labels.plans_costs_more,{amount:a}):h(this._labels.plans_saves,{amount:a}),c=["saves",l].filter(Boolean).join(" ");return`<td class="${["rule",o].filter(Boolean).join(" ")}" data-figure="without:${e.id}">${s}<div class="${c}">${i}</div></td>`}_partClasses(e,t){let s=e[t];return[t===0||e[t-1].group!==s.group?"rule":"",s.group==="earn"?"earn":""].filter(Boolean).join(" ")}_currentNote(e){return e?e.daily_charge_missing?this._labels.plans_current_daily_missing:"":this._labels.plans_no_current}_breakdownHidden(e){let t=this._gridOnly?"plans_breakdown_hidden_import":"plans_breakdown_hidden";return this._labels[e?`${t}_demand`:t]}_flows(e){if(!this._compared.hours)return"";let t=this._gridOnly?"plans_flows_import":"plans_flows",s=this._compared.left_out?.length?`${t}_compared`:t,o=this._labels[s];return`<div class="flows">${h(o,{imported:v(this._compared.imported_kwh,e),exported:v(this._compared.exported_kwh,e)})}</div>`}_installation(e){let t=this._compared.installation;if(!t||!("saved"in t))return"";let s=i=>Math.round(i*100),o=(s(t.without_installation)-s(t.paid))/100,a=x(o,e)==="loss"?"plans_installation_cost_more":"plans_installation_saved";return`<div class="installation">${h(this._labels[a],{saved:u(Math.abs(o),e),plan:I(t.plan),without:u(t.without_installation,e),paid:u(t.paid,e)})}</div>`}_installationHint(e){return e.some(s=>"without_installation"in s)&&!this._compared.installation?this._labels.plans_installation_hint:""}_leftOut(e){let t=this._compared.left_out??[];if(!t.length||!this._compared.hours)return"";let s=new Map;for(let n of t){let a=n.kwh!==void 0,l=`${a?"impossible":"missing"}:${n.source}`,i=s.get(l)??{source:n.source,impossible:a,whens:[]};i.whens.push(this._stretch(n,e)),s.set(l,i)}let o=new Map;for(let{source:n,impossible:a,whens:l}of s.values()){let i=l.join(", "),c=a?`impossible:${n}`:`missing:${i}`,d=o.get(c)??{when:i,impossible:a,sources:[]};d.sources.push(n),o.set(c,d)}return[...o.values()].map(n=>`<div class="flows left-out" data-source="${I(n.sources.join(" "))}">${this._leftOutWording(n,e)}</div>`).join("")}_leftOutWording({when:e,impossible:t,sources:s},o){if(t)return h(this._labels.plans_left_out_impossible,{when:e,sensor:this._sensor(s[0])});if(s.length>1){let n=s.map(i=>i===us?this._labels.plans_your_grid_meters:this._sensor(i)),a=this._labels.plans_left_out_many,l=new Intl.ListFormat(o,{type:"conjunction"}).format(n);return/(^|[.!?]\s+)\{sources\}/.test(a)&&(l=l.charAt(0).toLocaleUpperCase(o)+l.slice(1)),h(a,{when:e,sources:l})}return s[0]===us?h(this._labels.plans_left_out_meters,{when:e}):h(this._labels.plans_left_out_price,{when:e,sensor:this._sensor(s[0])})}_stretch(e,t){let s=new Date(e.from),o=new Date(e.to),n=ve(s,t)===ve(o,t),a={from:we(s,t),to:n?ie(o,t):we(o,t)};return e.kwh===void 0?h(this._labels.plans_stretch,a):h(this._labels.plans_stretch_kwh,{...a,kwh:v(e.kwh,t)})}_sensor(e){let t=this._hass?.states?.[e]?.attributes?.friendly_name,s=I(e);return t&&t!==e?`${I(t)} (${s})`:s}_plan(e,{current:t,cheapest:s,parts:o,without:n},a){let l=this._opened.has(e.id),i=this._name(e,s,l,a),c=1+o.length+2+(n?1:0);if(z(e)){let g=e.follows_prices?"plans_no_price_current":"plans_no_price",ne=e.no_price?h(this._labels[g],{sensors:(e.no_price_entities??[]).map(Os=>this._sensor(Os)).join(", ")}):this._labels.plans_incomplete;return`<tbody data-plan="${e.id}"><tr>${i}
        <td class="incomplete rule" colspan="${c-1}">${ne}</td></tr></tbody>`}let d=o.map((g,ne)=>this._part(e,g,a,this._partClasses(o,ne))).join(""),p=t&&e!==t?this._difference(e,t,a):"<td></td>",m=this._exportNotes(e,a).trim(),_=l&&e.breakdown?`<tr class="bill-row"><td colspan="${c}">${this._bill(e,a)}</td></tr>`:"";return`<tbody data-plan="${e.id}">
      <tr class="figures">${i}${d}${this._total(e,a)}${n?this._without(e,a):""}${p}</tr>
      ${m?`<tr class="note"><td colspan="${c}">${m}</td></tr>`:""}
      ${_}
    </tbody>`}_name(e,t,s,o){let n=this._beenOn(e,o),a=[e.current?["current",this._labels.plans_your_plan]:void 0,n?["been-on",n]:void 0,e===t?["cheapest",this._labels.plans_cheapest]:void 0].filter(Boolean).map(([i,c])=>`<span class="tag ${i}">${c}</span>`).join("");return`<th>${e.breakdown&&!z(e)?`<button class="open" type="button" aria-expanded="${s}">${I(e.name)}</button>`:I(e.name)}${ra(a)}</th>`}_beenOn(e,t){let s=e.been_on??[];if(!s.length)return"";let o=Jn(t),n=c=>I(ea(c,t)),a=s.find(c=>(!c.from||c.from<=o)&&(!c.until||c.until>=o));if(a)return a.from?h(this._labels.plans_since,{date:n(a.from)}):this._labels.plans_on_now;let l=s.filter(c=>c.from&&c.from>o).map(c=>c.from).sort()[0];if(l)return h(this._labels.plans_from,{date:n(l)});let i=s.map(c=>c.until).filter(Boolean).sort().at(-1);return i?h(this._labels.plans_until,{date:n(i)}):""}_archivedNote(){let e=this._compared.archived??0;if(!e)return"";let t=e===1?this._labels.plans_archived_one:this._labels.plans_archived_many;return h(t,{count:String(e)})}get _opened(){return this._openPlans??=new Set,this._openPlans}_afterRender(){this._listening||(this._listening=!0,this.shadowRoot.addEventListener("click",e=>{let s=e.target.closest?.("tr.figures")?.closest("tbody[data-plan]")?.dataset.plan;s&&(this._opened.has(s)?this._opened.delete(s):this._opened.add(s),this._render())}))}_bill(e,t){let{daily:s,demand:o}=e.breakdown,n=new Intl.NumberFormat(t.language,{maximumFractionDigits:2}),a=(d,p,m)=>U(t,{name:p,rate:h(this._labels.plans_per_day,{amount:u(d.rate,t)}),used:h(d.days===1?this._labels.plans_day:this._labels.plans_days,{days:n.format(d.days)}),amount:d.amount,side:ms(d.amount),key:m}),l=[a(s,this._labels.plans_daily,"daily"),...o?[a(o,this._labels.plans_demand,"demand")]:[],...this._importLines(e,t),...this._gridOnly?[]:this._exportLines(e,t),U(t,{name:this._labels.plans_total,money:_s("bill-total",e.total,this._labels,t),classes:"total"})],i=["",this._labels.plans_rate,this._labels.plans_used,this._labels.plans_amount].map(d=>`<th>${d}</th>`).join(""),c=e.breakdown.average_import_rate===null?"":ps(this._labels.plans_average_note);return`<table class="bill"><thead><tr>${i}</tr></thead><tbody>${l.join("")}</tbody></table>${c}`}_rate(e,t){return`${ke(e,t)} ${xe(t)}`}_averageOf({kwh:e,amount:t},s){return e?h(this._labels.plans_average,{rate:this._rate(t/e,s)}):""}_importLines(e,t){let{imports:s}=e.breakdown,o=this._averageVerdict(e,t),n=this._labels[e.follows_prices?"plans_your_prices":"plans_market_price"],a=s.map((i,c)=>U(t,{name:i.rate===null?n:i.name||this._labels.plans_unnamed_price,rate:i.rate===null?this._averageOf(i,t):this._rate(i.rate,t),used:v(i.kwh,t),amount:i.amount,side:"loss",key:"import-"+c})),l=o?.colour?"box-shadow: inset 4px 0 0 "+o.colour.edge:"";return a.push(U(t,{name:this._labels.plans_energy,rate:this._average(e,t,"bill-average",o),used:v(yt(s,"kwh"),t),amount:e.energy,side:"loss",key:"energy",classes:"subtotal",style:l})),a}_exportLines(e,t){let{exports:s}=e.breakdown,o=s.map((a,l)=>U(t,{name:this._exportName(a,e),rate:a.rate===null?this._averageOf(a,t):this._rate(a.rate,t),used:v(a.kwh,t),amount:-a.amount,side:"gain",key:"export-"+l}));s.length>1&&o.push(U(t,{name:this._labels.plans_export,used:v(yt(s,"kwh"),t),amount:-yt(s,"amount"),side:"gain",key:"export",classes:"subtotal"}));let n=(e.export_unpaid??0)+(e.export_carried??0);return n>0&&o.push(U(t,{name:this._labels.plans_capped,amount:n,side:"loss",key:"capped"})),o}_exportName(e,t){return e.rate===null?this._labels[t.follows_prices?"plans_your_export_price":"plans_market_price"]:e.name?e.name:e.beyond_allowance?this._labels.plans_export_beyond:this._labels.plans_export_rate}_average(e,t,s,o=this._averageVerdict(e,t)){if(!o)return"";let n=o.colour?` style="color: ${o.colour.text}"`:"";return`<span class="average" data-figure="${s}"${n} title="${I(o.title)}">${o.text}</span>`}_averageVerdict(e,t){let s=e.breakdown,o=s?.average_import_rate;if(o==null)return;let n=p=>this._rate(p,t),a=s.cheapest_import_rate,l=s.dearest_import_rate,i=l-a,c=i>0?tt((l-o)/i,{dark:J(this)}):void 0,d=e.rates?.import_market?this._labels.plans_average_title_market:this._labels.plans_average_title;return{colour:c,text:h(this._labels.plans_average,{rate:n(o).replace(" ","\xA0")}),title:h(d,{average:n(o),cheapest:n(a),dearest:n(l)})}}_exportNotes(e,t){return[["unpaid",e.export_unpaid,this._labels.plans_export_unpaid],["carried",e.export_carried,this._labels.plans_export_carried]].filter(([,s])=>s>0).map(([s,o,n])=>`<div class="difference" data-figure="export-${s}:${e.id}">${h(n,{amount:u(o,t)})}</div>`).join("")}_resolution(e){let t=this._compared.five_minute_from;if(!t)return this._labels.plans_market_hourly;let s=new Date(t);return s<=this._period.start?this._labels.plans_market_five_minutes:h(this._labels.plans_market_from,{date:we(s,e)})}_total(e,t){return _s(`total:${e.id}`,e.total,this._labels,t,"total rule")}_part(e,{key:t,figure:s=t,group:o},n,a=""){if(t==="daily"&&e.daily_charge_missing)return`<td${oe(a)} data-figure="${t}:${e.id}">${this._labels.plans_daily_missing}</td>`;if(t==="demand"&&!(s in e)){let m=e.demand_charge_missing?this._labels.plans_demand_missing:"";return`<td${oe(a)} data-figure="${t}:${e.id}">${m}</td>`}let l=o==="earn"?"gain":ms(e[s]);if(t!=="energy"||!e.breakdown)return wt(`${t}:${e.id}`,e[s],n,{classes:a,side:l});let i=x(e[s],n)?l:"",c=[a,i].filter(Boolean).join(" "),d=this._average(e,n,"average:"+e.id),p=d?"<div>"+d+"</div>":"";return`<td${oe(c)} data-figure="${t}:${e.id}">${u(e[s],n)}${p}</td>`}_difference(e,t,s){let o=t.total-e.total,n=x(o,s);if(!n)return`<td class="difference" data-figure="difference:${e.id}">${this._labels.plans_same_short}</td>`;let a=this._labels[n==="gain"?"plans_cheaper":"plans_dearer"],l=h(a,{amount:u(Math.abs(o),s)});return`<td class="difference ${n}" data-figure="difference:${e.id}">${l}</td>`}},ps=r=>`<div class="hint">${r}</div>`,ms=r=>r<0?"gain":"loss",Jn=r=>new Intl.DateTimeFormat("en-CA",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:r.timeZone}).format(new Date),ea=(r,e)=>new Intl.DateTimeFormat(e.language,{day:"numeric",month:"short",timeZone:"UTC"}).format(new Date(`${r}T12:00:00Z`)),yt=(r,e)=>r.reduce((t,s)=>t+s[e],0),ta=r=>r?` style="${r}"`:"",U=(r,{name:e,rate:t="",used:s="",amount:o,side:n,money:a,key:l,classes:i="",style:c=""})=>{let d=a??wt("bill-"+l,o,r,{side:n});return`<tr${oe(i)}><th${ta(c)}>${I(e)}</th><td>${t}</td><td>${s}</td>${d}</tr>`},oe=r=>r?` class="${r}"`:"",wt=(r,e,t,{classes:s="",side:o=""}={})=>{let n=x(e,t)?e:0,a=[s,n?o:""].filter(Boolean).join(" ");return`<td${oe(a)} data-figure="${r}">${u(n,t)}</td>`},_s=(r,e,t,s,o="")=>{if(x(-e,s)!=="gain")return wt(r,e,s,{classes:o,side:"loss"});let n=h(t.plans_in_credit,{amount:u(-e,s)});return`<td class="${[o,"gain"].filter(Boolean).join(" ")}" data-figure="${r}">${n}</td>`},ra=r=>r?`<span class="tags">${r}</span>`:"",I=r=>String(r).replaceAll(/[&<>"']/g,e=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[e]),vt=class extends f{},sa=()=>{b(gs,vt),y(fs,bt,{name:"Home Energy Advisor: Compare tariff plans",description:"What each tariff plan you have entered would have cost over the selected period, for the whole home."})};sa();var vs="hea-self-sufficiency-card",ws=`${vs}-editor`,ys=["energyUsed","energyFromGrid","energyFromGeneration","energyFromBattery","energyFromBatterySolar"],oa={maximumFractionDigits:0},bs=.005,xt=class extends F{static titleKey="title_self_sufficiency";static chartTag="ha-gauge";static bearingCard={type:"energy-self-sufficiency-gauge"};static emptyKey="no_energy_in_period";static cardStyle=`
    .intro {
      margin-bottom: var(--hea-space-m);
      color: var(--secondary-text-color);
    }
    .gauges {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
      gap: var(--hea-space-l);
    }
    /* One column, as wide as the cell up to Home Assistant's own cap on an
       energy gauge. A grid rather than a flex column, whose centring would
       shrink the gauge to nothing: its arc sizes itself to the width given. */
    .gauge {
      display: grid;
      grid-template-columns: minmax(0, 250px);
      justify-content: center;
    }
    ha-gauge { display: block; }
    .headline {
      margin-top: var(--hea-space-s);
      text-align: center;
      color: var(--secondary-text-color);
      font-size: 0.85em;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .share { margin-top: var(--hea-space-l); color: var(--secondary-text-color); }
    .value { color: var(--primary-text-color); font-weight: 500; }
    .note {
      margin-top: var(--hea-space-m);
      color: var(--secondary-text-color);
      font-size: 0.8em;
    }
  `;static getConfigElement(){return document.createElement(ws)}getCardSize(){return 4}_isEmpty(){return this._totals().energyUsed<=0}_totals(){return(this._result?.devices??[]).reduce((e,t)=>{for(let s of ys)e[s]+=t[s];return e},Object.fromEntries(ys.map(e=>[e,0])))}_shares(){let e=this._totals(),t=e.energyUsed,s=i=>e[i]/t,o=s("energyFromBatterySolar"),n=s("energyFromGeneration")+o,a=s("energyFromBattery")-o,l=s("energyFromGrid");return{generation:n,storedSolar:o,battery:a,grid:l,unaccounted:Math.max(0,1-n-a-l)}}_body(e){let t=super._body(e);return!this._chartReady||this._isEmpty()?t:`${t}${this._breakdown(e)}`}_gauges(){let e=this._shares(),t=this._totals().energyFromBattery>0;return[{key:"generation",label:this._labels.from_generation,note:e.storedSolar>bs?this._labels.including_stored_solar:"",colour:"var(--energy-solar-color, #ff9800)"},t&&{key:"storedSolar",label:this._labels.of_which_stored_solar,colour:"var(--energy-solar-color, #ff9800)"},t&&{key:"battery",label:this._labels.from_battery_grid,colour:"var(--energy-battery-out-color, #4db6ac)"},{key:"grid",label:this._labels.from_grid,colour:"var(--energy-grid-consumption-color, #488fc2)"}].filter(Boolean).map(s=>({...s,value:e[s.key]}))}_chartMarkup(){let e=K(this._hass),t=h(this._labels.energy_used_came_from,{energy:v(this._totals().energyUsed,e)}),s=this._gauges().map(({key:o,label:n,note:a,colour:l})=>`
        <div class="gauge">
          <ha-gauge data-gauge="${o}" style="--gauge-color: ${l}"></ha-gauge>
          <div class="headline">${n}</div>
          ${a?`<div class="headline">${a}</div>`:""}
        </div>`).join("");return`<div class="intro" data-figure="energy-used">${t}</div>
      <div class="gauges">${s}</div>`}_breakdown(e){let{unaccounted:t}=this._shares();return`${t>bs?`<div class="share">${this._labels.unaccounted}
            <span class="value" data-share="unaccounted">${Z(t,e)}</span></div>`:""}<div class="note">${this._labels.self_sufficiency_note}</div>`}_afterRender(){if(!this._chartReady||this._isEmpty())return;let e=Object.fromEntries(this._gauges().map(({key:t,value:s})=>[t,s]));for(let t of this.shadowRoot.querySelectorAll("ha-gauge"))t.hass=this._hass,t.min=0,t.max=100,t.value=e[t.dataset.gauge]*100,t.label="%",t.formatOptions=oa,t.locale=this._hass?.locale}},kt=class extends f{},na=()=>{b(ws,kt),y(vs,xt,{name:"Home Energy Advisor: Self-sufficiency",description:"What share of the selected period's energy came from the household's own generation."})};na();var xs="hea-sources-card",ks=`${xs}-editor`,aa=({energyFromGrid:r,energyUsed:e})=>e>0&&r>=0&&r<=e?r/e:void 0,ia=[{field:"name",label:"device"},{field:"energyUsed",label:"energy",format:v},{field:"energyFromGrid",label:"grid",format:v},{field:"energyFromGeneration",label:"generation",format:v},{field:"energyFromBattery",label:"battery",format:v},{derive:aa,label:"from_grid",format:Z}],Es={energy_used:{field:"energyUsed",label:"energy_used"},energy_from_grid:{field:"energyFromGrid",label:"from_grid"},energy_from_generation:{field:"energyFromGeneration",label:"from_generation"},energy_from_battery:{field:"energyFromBattery",label:"from_battery"}},Et=class extends j{static titleKey="title_sources";static columns=ia;static sorts=Es;static defaultSort="energy_used";static getConfigElement(){return document.createElement(ks)}},St=class extends f{_extraSchema(){return Re(Es,E(this._hass))}},la=()=>{b(ks,St),y(xs,Et,{name:"Home Energy Advisor: Energy sources",description:"Grid, generation and battery behind each device's energy over the period."})};la();var As="hea-totals-card",$s=`${As}-editor`,Ss=[{key:"actualCost",label:"paid"},{key:"costAtGridPrice",label:"would_have_paid"},{key:"costSavings",label:"saved"}],At=class extends O{static titleKey="title_totals";static cardStyle=`${Ee}
    .figures { display: flex; flex-wrap: wrap; gap: var(--hea-space-l); }
    .figure {
      flex: 1 1 8em;
      display: flex;
      flex-direction: column;
      gap: var(--hea-space-xs);
    }
    .compare { color: var(--secondary-text-color); font-size: 0.8em; }
    .label {
      color: var(--secondary-text-color);
      font-size: 0.85em;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .value {
      color: var(--primary-text-color);
      font-size: 1.6em;
      font-weight: 500;
      white-space: nowrap;
    }
    /*
     * Three figures at 8em plus two gaps need about 368px, and a phone leaves
     * roughly 340px of card - so they wrapped two-then-one, orphaning Saved on
     * a line of its own, and the comparison line wrapped again inside its
     * column (HEA-103). One per row reads better than an uneven grid: the
     * label sits against its figure and nothing is squeezed.
     */
    @media (max-width: 767px) {
      .figures { flex-direction: column; gap: var(--hea-space-m); }
      .figure {
        flex: 1 1 auto;
        flex-direction: row;
        flex-wrap: wrap;
        align-items: baseline;
        justify-content: space-between;
        gap: var(--hea-space-m);
      }
      /* Its own line beneath the pair, rather than a third thing competing
         for the same row - it is a qualification of the figure, not a peer. */
      .compare { flex-basis: 100%; text-align: right; }
    }
  `;static getConfigElement(){return document.createElement($s)}getCardSize(){return 3}_body(e){let t=this._result?.totals;return`<div class="figures">${(this._result?.gridOnly?Ss.slice(0,1):Ss).map(({key:n,label:a})=>{let l=t?.[n],i=n==="costSavings"?x(l,e):"",c=i?` ${i}`:"";return`
        <div class="figure">
          <span class="label">${Se(a)}${this._labels[a]}</span>
          <span class="value${c}" data-figure="${n}">${u(l,e)}</span>
          ${this._comparedTo(n,l,e)}
        </div>`}).join("")}</div>`}_comparedTo(e,t,s){let o=this._result?.totals?.before?.[e];if(!Number.isFinite(o)||!Number.isFinite(t))return"";let n=V(e,t-o,s);return`<span class="${n?`compare ${n}`:"compare"}" data-compare="${e}">${h(this._labels.compared,{change:Y(t-o,s),before:u(o,s)})}</span>`}},$t=class extends f{},ca=()=>{b($s,$t),y(As,At,{name:"Home Energy Advisor: Totals",description:"What the selected period cost, what it would have cost at grid price, and the difference."})};ca();
