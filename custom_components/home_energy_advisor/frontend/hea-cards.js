var Ls=[4,4,0,0],Ms=[0,0,4,4],Nt=r=>r!==null&&typeof r=="object"&&!Array.isArray(r),Hs=r=>{let e=Nt(r)?r.value:r;return Array.isArray(e)?e[1]:e},Pe=(r,e)=>{let t=Nt(r)?{...r}:{value:r};return{...t,itemStyle:{...t.itemStyle,...e}}},we=r=>{let e=Math.max(...r.map(({data:s})=>s.length),0),t=r.map(({data:s})=>[...s]);for(let s of Gs(r))for(let o=0;o<e;o++)Ps(t,o,s);return r.map((s,o)=>({...s,data:t[o]}))},Gs=r=>{let e=new Map;return r.forEach((t,s)=>{let o=t.stack??Symbol(s),a=e.get(o);a?a.push(s):e.set(o,[s])}),[...e.values()]},Ps=(r,e,t)=>{let s=!1,o=!1;for(let a=t.length-1;a>=0;a--){let n=t[a],l=r[n][e];if(l===void 0)continue;let i=Hs(l);i?i>0&&!s?(r[n][e]=Pe(l,{borderRadius:Ls}),s=!0):i<0&&!o&&(r[n][e]=Pe(l,{borderRadius:Ms}),o=!0):r[n][e]=Pe(l,{borderWidth:0})}};var Lt="_energy",je="energy_";var js=(r,e)=>{let t=r||(e?`${je}${e}`:"");return t?t.startsWith(je)?`_${t}`:`_${je}${t}`:Lt},Bs=(r,e)=>typeof r=="string"&&r.startsWith(Lt)&&e!==null&&typeof e=="object"&&typeof e.subscribe=="function"&&"start"in e,Ws=(r=new Date)=>{let e=new Date(r);return e.setDate(e.getDate()-30),e.setHours(0,0,0,0),{start:e,end:r,fallback:!0}},Us=r=>{let e=r?.connection;if(!e)return{};let t={};for(let s of Object.keys(e)){let o;try{o=e[s]}catch{continue}Bs(s,o)&&(t[s]=o)}return t},zs=(r,e)=>{let t=Us(r),s=js(e,r?.panelUrl);if(t[s])return t[s];let[o]=Object.values(t);return o??null},Ks=r=>r?.startCompare&&r?.endCompare?{compare:{start:r.startCompare,end:r.endCompare,mode:r.compareMode}}:{},Mt=(r,e,t)=>{let s=null,o=null,a=0,n=r,l=c=>{if(s)return!0;let d=zs(c,e);if(!d)return!1;let p=_=>t({start:d.start,end:d.end,fallback:!1,...Ks(_)});return s=d.subscribe(p),p(),!0},i=()=>{o=setTimeout(()=>{o=null,a+=1,!l(n)&&a<40&&i()},250)};return t(Ws()),l(r)||i(),{retry:c=>(c&&(n=c),l(n)),unsubscribe:()=>{o&&clearTimeout(o),o=null;try{typeof s=="function"&&s()}catch{}s=null}}};var xe="sensor.home_energy_advisor_devices",Ys="home_energy_advisor",ke=r=>{if(r?.states?.[xe])return xe;let e=r?.entities;if(!e)return xe;for(let[t,s]of Object.entries(e))if(s?.platform===Ys&&Array.isArray(r?.states?.[t]?.attributes?.devices))return t;return xe},x=(r,e=void 0)=>{let t=r?.states?.[e??ke(r)]?.attributes?.devices;return Array.isArray(t)?t.filter(s=>s?.key).map(Pt):[]},V=(r,e=void 0)=>{let t=r?.states?.[e??ke(r)]?.attributes?.whole_home;return t?.key?Pt(t):null},Ht=(r,e=void 0)=>{let t=r?.states?.[e??ke(r)]?.attributes?.settled_until;if(typeof t!="string")return null;let s=new Date(t);return Number.isNaN(s.getTime())?null:s},Gt=(r,e=void 0)=>{let t=r?.states?.[e??ke(r)]?.attributes?.labels;return t&&typeof t=="object"?t:{}},Pt=r=>({key:r.key,name:r.name||r.key,deviceId:r.device_id??null,untracked:!!r.untracked,statistics:r.statistics??{},areaId:r.area_id??null,areaName:r.area_name??null,floorId:r.floor_id??null,floorName:r.floor_name??null,upstream:r.upstream??null,gross:!!r.gross,labels:Array.isArray(r.labels)?r.labels:[]});var jt=Object.freeze({kind:"all",id:null}),qs={area:"areaId",floor:"floorId"},Be=new Map,We=r=>(Be.has(r)||Be.set(r,{filter:jt,listeners:new Set}),Be.get(r)),me=r=>We(r).filter,Ee=(r,e)=>{let{listeners:t}=We(r);return t.add(e),()=>t.delete(e)},Bt=(r,e)=>{let t=We(r),s={kind:e?.kind??"all",id:e?.id??null};if(!(s.kind===t.filter.kind&&s.id===t.filter.id)){t.filter=s;for(let o of t.listeners)try{o(s)}catch(a){console.warn("home-energy-advisor: a card could not follow the filter",a)}}},Wt=(r,e)=>{let{kind:t,id:s}=e??jt;if(t==="all")return!0;if(t==="device")return r.key===s;if(r.untracked)return!1;if(t==="label")return(r.labels??[]).includes(s);let o=qs[t];return o?(r[o]??null)===s:!0};var Ut={day:"numeric",month:"short",year:"numeric"},Z=r=>({language:r?.locale?.language||void 0,currency:r?.config?.currency||void 0,timeFormat:r?.locale?.time_format||void 0,timeZone:r?.locale?.time_zone==="server"?r?.config?.time_zone:void 0}),Vs=({timeFormat:r,language:e})=>{if(r==="language"||r==="system"||!r){let t=r==="system"?void 0:e;return new Date("January 1, 2023 22:00:00").toLocaleString(t).includes("10")}return r==="12"},_e=(r,e)=>new Intl.DateTimeFormat(e.language,{hour:"numeric",minute:"2-digit",hourCycle:Vs(e)?"h12":"h23",timeZone:e.timeZone}).format(r),F=(r,e)=>new Intl.DateTimeFormat(e.language,{...Ut,timeZone:e.timeZone}).format(r),$e=(r,e)=>`${F(r,e)}, ${_e(r,e)}`,Zs=(r,e)=>new Intl.DateTimeFormat(e.language,{weekday:"short",month:"short",day:"numeric",timeZone:e.timeZone}).format(r),Xs={hour:3600*1e3},zt=(r,e,t)=>{let s=Xs[e];if(!s)return Zs(r,t);let o=new Date(r.getTime()+s);return`${_e(r,t)} \u2013 ${_e(o,t)}`},u=(r,{language:e,currency:t})=>typeof r!="number"||!Number.isFinite(r)?"-":new Intl.NumberFormat(e,{...Kt(t),signDisplay:"negative"}).format(r),Kt=r=>r?Ue(r):{minimumFractionDigits:2,maximumFractionDigits:2},Ue=r=>({style:"currency",currency:r,currencyDisplay:"narrowSymbol"}),Yt=(r,{language:e,currency:t}={})=>{let o=10**new Intl.NumberFormat(e,Kt(t)).resolvedOptions().maximumFractionDigits;return Math.round(r*o)/o},X=(r,{language:e,currency:t})=>{if(typeof r!="number"||!Number.isFinite(r))return"-";let s=t?{...Ue(t),signDisplay:"exceptZero"}:{minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:"exceptZero"};return new Intl.NumberFormat(e,s).format(r)},Qs=new Set(["actualCost","costAtGridPrice","energyUsed"]),Js=new Set(["costSavings"]),k=(r,e)=>{if(typeof r!="number"||!Number.isFinite(r))return"";let t=Yt(r,e);return t===0?"":t>0?"gain":"loss"},eo=new Set(["actualCost","costAtGridPrice","costSavings"]),Q=(r,e,t)=>{if(typeof e!="number"||!Number.isFinite(e))return"";let s=eo.has(r)?Yt(e,t):e;return s===0?"":Qs.has(r)?s<0?"gain":"loss":Js.has(r)?s>0?"gain":"loss":""},J=(r,e)=>{if(!Array.isArray(r))return"-";let[t,s]=r;if(![t,s].every(n=>Number.isFinite(n)))return"-";if(t===s)return u(t,e);let[o,a]=t<=s?[t,s]:[s,t];return`${u(o,e)} - ${u(a,e)}`},b=(r,{language:e})=>typeof r!="number"||!Number.isFinite(r)?"-":`${new Intl.NumberFormat(e,{maximumFractionDigits:1}).format(r)} kWh`,qt={EUR:{symbol:"c",per:100},USD:{symbol:"\xA2",per:100},GBP:{symbol:"p",per:100}},P=(r,{language:e})=>typeof r!="number"||!Number.isFinite(r)?"-":new Intl.NumberFormat(e,{minimumFractionDigits:r===0?0:2,maximumFractionDigits:2}).format(r),j=({language:r,currency:e})=>e?Vt(r,e):"",Vt=(r,e)=>new Intl.NumberFormat(r,Ue(e)).formatToParts(0).find(t=>t.type==="currency")?.value??"",ee=({language:r,currency:e})=>{if(!e)return"/kWh";let t=qt[e];return`${t?t.symbol:Vt(r,e)}/kWh`},te=(r,{language:e,currency:t})=>{if(typeof r!="number"||!Number.isFinite(r))return"-";let s=t?qt[t]:void 0;return new Intl.NumberFormat(e,{minimumFractionDigits:s?1:0,maximumFractionDigits:s?2:3}).format(s?r*s.per:r)},re=(r,{language:e})=>typeof r!="number"||!Number.isFinite(r)?"-":new Intl.NumberFormat(e,{style:"percent",maximumFractionDigits:0}).format(r),m=r=>String(r).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;"),N=(r,{language:e})=>r?new Intl.DateTimeFormat(e,Ut).formatRange(r.start,r.end):"";var Xt="common",Qt="home_energy_advisor",Zt=`component.${Qt}.${Xt}.card_`,Ke=Object.freeze({paid:"Paid",would_have_paid:"Would have paid",saved:"Saved",lost:"Lost",range_column:"Paid (min-max)",range_note:"Paid (min-max) is the widest range these readings allow, not a typical error: a meter that reports every 30-90 minutes leaves the exact moment of use unknown.",range_whole_home:"What you paid could honestly sit between {range} - the widest these readings allow, not a typical error.",range_device:"What you paid could be between {range}.",range_note_rollover:"Hover over or tap a figure in Paid to see the range it could honestly have been. That range is the widest these readings allow, not a typical error: a meter that reports every 30-90 minutes leaves the exact moment of use unknown.",forgone_column:"Could have earned",forgone_note:"Could have earned is what the generation each device used could have earned had you exported it instead, at your export rate at the time. It is money you did not receive, not money you paid, and it is not part of Paid.",forgone_hidden_note:"Could have earned, what the generation each device used could have earned had you exported it instead, is shown on a wider screen.",device_costs_note:"The solid part of each bar is what the device cost. The whole bar is what it would have cost had all its energy come from the grid, at your grid price at the time.",compared:"{change} vs {before}",compared_period:"{period} vs {compared}",saved_share:"{percent} of what you would have paid was saved.",lost_share:"{percent} more was paid than the grid would have cost.",change:"Change",compared_series:"Earlier period",device:"Device",energy:"Energy",rate:"Rate",total:"Total",grid:"Grid",generation:"Generation",battery:"Battery",from_grid:"From the grid",from_generation:"From generation",from_battery:"From the battery",from_battery_grid:"From battery (grid)",of_which_stored_solar:"Of which stored generation",energy_used_came_from:"Where the {energy} of energy used came from",including_stored_solar:"including stored generation",energy_used:"Energy used",unaccounted:"Unaccounted",self_sufficiency_note:"Generation stored in the battery, such as solar, counts as your own. Battery energy charged from the grid does not, and is shown on its own.",household:"Household",generation_saved:"Generation saved",battery_saved:"Battery saved",exports_earned:"Exports earned",installation_note:"For the whole home: your own generation, your battery and your exports, measured against your current tariff. What the battery lost is taken off what it saved.",no_installation:"There is no generation or battery here, so nothing for an installation to have earned.",title_installation:"What your installation earned",title_plans:"Compare tariff plans",tab_summary:"Summary",tab_devices:"Devices",tab_tariffs:"Tariffs",plans_your_plan:"Current plan",plans_cheapest:"Cheapest",plans_on_now:"Your plan",plans_since:"Your plan since {date}",plans_until:"Your plan until {date}",plans_from:"Your plan from {date}",plans_archived_one:"{count} plan is archived and not shown. To bring it back, untick Archived in its settings.",plans_archived_many:"{count} plans are archived and not shown. To bring one back, untick Archived in its settings.",plans_energy:"Import cost",plans_export:"Export income",plans_daily:"Daily charges",plans_plan:"Plan",plans_you_pay:"What you pay",plans_you_earn:"What you earn",plans_market_price:"Market price",plans_export_rate:"Export",plans_per_day:"{amount}/day",plans_total:"Total",plans_without_group:"Buying everything",plans_without:"from the grid",plans_saves:"your installation saves you {amount}",plans_costs_more:"your installation costs you {amount} more",plans_vs_current:"vs current plan",plans_same_short:"The same",plans_in_credit:"{amount} in credit",plans_cheaper:"{amount} cheaper",plans_dearer:"{amount} dearer",plans_flows:"Imported {imported} and exported {exported} in this period.",plans_flows_compared:"Imported {imported} and exported {exported} in the hours compared.",plans_flows_import:"Imported {imported} in this period.",plans_flows_import_compared:"Imported {imported} in the hours compared.",plans_breakdown_hidden:"Import cost, export income and daily charges are shown on a wider screen.",plans_breakdown_hidden_import:"Import cost and daily charges are shown on a wider screen.",plans_breakdown_hidden_demand:"Import cost, export income, daily charges and demand charges are shown on a wider screen.",plans_breakdown_hidden_import_demand:"Import cost, daily charges and demand charges are shown on a wider screen.",plans_incomplete:"Not every hour has a price, so it cannot be compared. Edit the plan to finish its bands.",plans_note:"For the whole home: each plan priced at the electricity you actually imported and exported, as if your battery had run the same way. Prices are compared as you entered them.",plans_no_readings:"Your grid meters recorded nothing in this period, so there is nothing to compare.",plans_no_current:"Your current plan could not be priced for this period, so no plan is compared with it.",plans_current_daily_missing:"Plans are compared with your current plan once it has its daily charge: Settings > Repairs asks for it.",plans_your_prices:"The prices you pay",plans_your_export_price:"Your export price",plans_daily_missing:"Not given yet",plans_installation_saved:"Your installation saved you {saved}: on {plan}, buying everything from the grid, you'd have paid {without}, and you paid {paid}.",plans_installation_cost_more:"Your installation cost you {saved} more: on {plan}, buying everything from the grid, you'd have paid {without}, and you paid {paid}.",plans_installation_saved_current:"Your installation saved you {saved}: at your current plan's prices, buying everything from the grid, you'd have paid {without}, and you paid {paid}.",plans_installation_cost_more_current:"Your installation cost you {saved} more: at your current plan's prices, buying everything from the grid, you'd have paid {without}, and you paid {paid}.",plans_installation_hint:"To see what your installation saved you, tick The plan I'd be on without my installation in that plan's settings.",plans_demand:"Demand charges",plans_demand_missing:"No reading",plans_demand_note:"Demand charges are counted in Buying everything from the grid too, so what your installation saves leaves out what it saved by lowering your peak.",plans_no_price:"{sensors} recorded no statistics in this period, so it cannot be compared. Check it in Developer Tools > Statistics: a price sensor needs the state class measurement for Home Assistant to keep them.",plans_no_price_current:"{sensors} has no statistics for some of this period, so your current plan cannot be priced. To price those hours, add the plans you were on, each with the day it started, under Plans you've been on, in your current plan's settings. To keep its statistics from now on, give the sensor the state class measurement.",plans_current_history_from:"Hours your price sensors have no statistics for are priced at the plan you were on that day: {plans}.",plans_export_unpaid:"{amount} of export not paid: capped at each month's energy cost.",plans_export_carried:"{amount} of export carried forward and not yet used.",plans_left_out_meters:"Left out of every plan, daily charges included: {when}. Your grid meters recorded nothing then.",plans_left_out_price:"Left out of every plan, daily charges included: {when}. {sensor} recorded no statistics then. Check it in Developer Tools > Statistics.",plans_left_out_many:"Left out of every plan, daily charges included: {when}. {sources} recorded nothing then. Check any sensor named in Developer Tools > Statistics.",plans_your_grid_meters:"your grid meters",plans_stretch:"{from} to {to}",plans_stretch_kwh:"{from} to {to} ({kwh})",plans_left_out_impossible:"Left out of every plan, daily charges included: {when}. {sensor} recorded more than a home can use in an hour then. Correct it from Settings > Repairs.",plans_open:"Select a plan to see its total line by line, as a bill lists it.",plans_rate:"Rate",plans_used:"Used",plans_amount:"Amount",plans_day:"{days} day",plans_days:"{days} days",plans_unnamed_price:"Price",plans_export_beyond:"Export beyond its allowance",plans_capped:"Not paid under the export cap",plans_average:"average {rate}",plans_average_title:"{average} on average: your cheapest price is {cheapest} and your dearest {dearest}.",plans_average_title_market:"{average} on average: the cheapest hour you imported in was {cheapest}, and the dearest {dearest}.",plans_average_note:"The average is the import cost divided by the kWh imported: worked out from your use, not one of the plan's prices.",plans_market_hourly:"Market prices are applied hour by hour, at each hour's average.",plans_market_five_minutes:"Market prices are applied five minutes at a time.",plans_market_from:"Market prices are applied five minutes at a time from {date}, and hour by hour, at each hour's average, before that.",no_plans:"No tariff plans yet. Add one from the Home Energy Advisor integration, with Add tariff plan.",title_totals:"Cost summary",title_devices:"Cost by device",title_device_costs:"What each device cost",title_cost_over_time:"Cost over time",title_sources:"Where the energy came from",title_self_sufficiency:"Self-sufficiency",title_distribution:"Where the cost went",title_distribution_energy:"Where the energy went",no_devices:"No devices are being tracked yet.",no_devices_in_filter:"No tracked device matches what the page is showing.",title_filter:"Show",filter_everything:"Everything",filter_rooms:"Rooms",filter_floors:"Floors",filter_labels:"Labels",filter_devices:"Devices",filter_unfiled:"Not in one",device_untracked:"Untracked",hourly_shape_estimate:"One device's hourly shape is an estimate: each meter reading is spread across the hours it spanned, so cost may not land in the hour the energy was used.",still_accruing:"The last interval is still being counted, so its bar will grow. Figures are complete about twenty minutes behind the clock, which is how long meters are given to report.",statistics_failed:"Statistics could not be loaded.",loading:"Loading\u2026",no_picker:"Add an Energy date picker card to choose the range.",chart_not_loaded:"Home Assistant's chart component is not loaded. Adding any energy or statistics card to this dashboard will load it.",no_cost_in_period:"No cost recorded in this period.",no_energy_in_period:"No energy recorded in this period.",editor_title:"Title",editor_collection_key:"Energy period (collection key)",editor_devices:"Devices (all, if none are chosen)",editor_sort_by:"Order by",editor_layout:"Layout",editor_metric:"Measure by",editor_group_by_floor:"Group by floor",editor_group_by_area:"Group by area",editor_range:"Show the cost range as",editor_range_auto:"Automatic: a column where there is room",editor_range_rollover:"A rollover on Paid",editor_range_column:"Its own column",editor_hide_columns:"Columns to hide (Device and Paid are always shown)",title_bills:"Bills checked",bills_none:"No bills yet. Add one from the Home Energy Advisor integration, with Add bill.",bills_period_energy:"{period}: energy",bills_period_price:"{period}: price",bills_energy:"Energy",bills_price:"Price",bills_daily:"Daily charges",bills_per_day:"{amount}/day",bills_total:"Total",bills_export_energy:"Export: energy",bills_export_price:"Export: price",bills_export_credit:"Export: credit",bills_both:"Bill {bill}, charged {charged}",bills_low:"HEA is low",bills_high:"HEA is high",bills_tolerance:"Each figure is how far what HEA charged is from the bill. ! marks one further out than meter accuracy explains, 3% for energy and totals, or more than 1% out for a price or the daily charges. Hover over or tap a figure to see both.",bills_price_changed:"{bill}: HEA's recorded price for {period} changed on {day}.",bills_left_out:"{bill}: hours with no data were left out, so were not charged.",bills_no_current_plan:"{bill}: there is no current plan to check it against.",bills_no_price:"{bill}: the current plan has no price for some of its days, from {entities}.",bills_no_daily_charge:"{bill}: the current plan has no daily charge yet. Answer its Repair, or give it on the current plan's settings.",title_payback:"Payback",payback_none:"Nothing entered yet. Add what the installation cost from the Home Energy Advisor integration, with Add installation cost.",payback_spent:"Spent",payback_recovered:"Recovered",payback_to_recover:"Still to recover",payback_beyond:"Recovered beyond what it cost",payback_saved:"Saved, from your statistics",payback_typed:"Saved up to {day}, from your records",payback_rebates:"Rebates paid",payback_against:"What it saved is measured against {plan}.",payback_against_current:"What it saved is measured against your current plan, buying everything from the grid. If you would be on another plan without your installation, mark it in that plan's settings.",payback_paid_back:"It paid for itself on {day}.",payback_projected:"At the last 12 months' saving, it pays for itself around {day}.",payback_estimate:"An estimate from your own figures, counting rebates still to come on their days. It knows nothing of price changes, wear or repairs to come.",payback_not_on_course:"At the last 12 months' saving, it is not on course to pay for itself.",payback_too_soon:"A date it pays for itself by needs 12 whole months of saving, so it appears on {day}.",payback_unpriced_year:"No date it pays for itself by yet: some of the last 12 months could not be worked out.",payback_no_plan:"To work out what it saved, mark the plan you would be on without your installation, in that plan's settings.",payback_no_data:"{period}: no statistics, so no saving is counted. To cover it, add what the installation recovered before Home Energy Advisor.",payback_not_priced:"{period}: what it saved could not be worked out, because a plan could not be priced. The Tariffs tab says why."}),ze=new Map,Jt=new Map,er=r=>r?.locale?.language||r?.language||"en",E=r=>{let e=er(r);return ze.has(e)||ze.set(e,to(r,e).then(t=>(Jt.set(e,t),t))),ze.get(e)},to=async(r,e)=>{try{let{resources:t}=await r.callWS({type:"frontend/get_translations",language:e,category:Xt,integration:[Qt]});return Object.freeze({...Ke,...ro(t)})}catch(t){return console.warn("home-energy-advisor: falling back to English labels",t),Ke}},S=r=>Jt.get(er(r))??Ke,ro=r=>Object.fromEntries(Object.entries(r??{}).filter(([e,t])=>e.startsWith(Zt)&&t).map(([e,t])=>[e.slice(Zt.length),t])),h=(r,e)=>Object.entries(e).reduce((t,[s,o])=>t.replaceAll(`{${s}}`,o),r);var A=Object.freeze({energyUsed:"energy_used",actualCost:"actual_cost",costAtGridPrice:"cost_at_grid_price",energyFromGrid:"energy_from_grid",energyFromGeneration:"energy_from_generation",energyFromBattery:"energy_from_battery",energyFromBatterySolar:"energy_from_battery_solar",forgoneExport:"forgone_export"}),H=Object.freeze({costFloor:"lowest_possible_cost",costCeiling:"highest_possible_cost"}),Ye=()=>Object.fromEntries(Object.keys(A).map(r=>[r,0])),or=1440*60*1e3,ar={hour:3600*1e3,day:or},so=2,se=(r,e)=>r?.statistics?.[e],fe=r=>A.costAtGridPrice in(r?.statistics??{}),nr=(r,e,t,s=!1)=>e==="costAtGridPrice"&&!fe(r)?se(r,A.actualCost):e==="energyFromGrid"&&s?se(r,A.energyUsed):se(r,t),oo=r=>[A.energyFromGrid,A.energyFromGeneration,A.energyFromBattery].some(e=>e in(r?.statistics??{})),ao=r=>r.length>0&&!r.some(oo),oe=(r,e=[])=>{let t=x(r);return ao(t.length?t:e)},no=(r,e)=>{let t=r.flatMap(s=>[...Object.values(A),...Object.values(H)].map(o=>se(s,o)).filter(Boolean));return!e?.statistics||r.length===0?t:[...t,...Object.values(H).map(s=>se(e,s)).filter(Boolean)]},ir=(r,e)=>{if(!e)return r;let t=new Map(e.devices.map(s=>[s.key,s]));return{...r,totals:{...r.totals,before:e.totals},devices:r.devices.map(s=>({...s,before:t.get(s.key)})),seriesBefore:io(e.series,r.period,e.period)}},io=(r,e,t)=>{if(!r?.length)return;let s=e.start.getTime()-t.start.getTime();return r.map(o=>({...o,start:new Date(o.start.getTime()+s),actualStart:o.start}))},R=({start:r,end:e})=>e-r>so*or?"day":"hour",tr=(r,e,t)=>{if(e!=="day")return new Date(r.getTime()+t*ar.hour);let s=new Date(r);return s.setDate(s.getDate()+t),s},lr=(r,e)=>{if(!r.length||!e)return r;let t=R(e),s=new Map(r.map(n=>[n.start.getTime(),n])),o=r[0].start,a=[];for(let n=0;;n--){let l=tr(o,t,n);if(l.getTime()<e.start.getTime())break;a.push(s.get(l.getTime())??rr(l))}a.reverse();for(let n=1;;n++){let l=tr(o,t,n);if(l.getTime()>=e.end.getTime())break;a.push(s.get(l.getTime())??rr(l))}return a},rr=r=>({...Ye(),start:r,costSavings:0,accruing:!1}),sr=new WeakMap,lo=(r,e)=>{let t=r.connection??r,s=sr.get(t);s||(s=new Map,sr.set(t,s));let o=JSON.stringify(e),a=s.get(o);if(a)return a;let n=r.callWS(e).finally(()=>s.delete(o));return s.set(o,n),n},qe=async(r,e,t,s,o=null)=>{let a=no(e,s),n=a.length?await lo(r,{type:"recorder/statistics_during_period",start_time:t.start.toISOString(),end_time:t.end.toISOString(),statistic_ids:a,period:R(t),types:["change"]}):{},l=oe(r,e),i=uo(e.map(c=>ho(c,n,t,l)));return{period:t,gridOnly:l,devices:i,totals:mo(i),wholeHome:cr(s,n,t),series:co(e,n,t,o,l)}},cr=(r,e,t)=>{if(!r)return;let s={};for(let[o,a]of Object.entries(H)){let n=e?.[se(r,a)];if(!Array.isArray(n))return;s[o]=hr(n,t)}return s},co=(r,e,t,s,o)=>{let a=new Map,n=new Set(r.filter(i=>i.gross).map(i=>i.key));for(let i of r.filter(c=>!n.has(c.upstream)))for(let[c,d]of Object.entries(A)){let p=e?.[nr(i,c,d,o)];for(let _ of dr(p,t)){let f=a.get(_.start)??Ye();f[c]+=_.change,a.set(_.start,f)}}let l=ar[R(t)]??0;return[...a.entries()].sort(([i],[c])=>i-c).map(([i,c])=>({...c,start:new Date(i),costSavings:c.costAtGridPrice-c.actualCost,accruing:s?i+l>s.getTime():!1}))},ho=(r,e,t,s)=>{let o=Object.fromEntries(Object.entries(A).map(([a,n])=>[a,hr(e?.[nr(r,a,n,s)],t)]));return{...r,...o,...cr(r,e,t),costSavings:o.costAtGridPrice-o.actualCost}},uo=r=>{let e=new Map;for(let t of r)t.upstream&&e.set(t.upstream,[...e.get(t.upstream)??[],t]);return r.map(t=>{if(!t.gross)return t;let s={...t};for(let o of Object.keys(A)){let a=(e.get(t.key)??[]).reduce((n,l)=>n-l[o],t[o]);s[o]=Math.abs(a)<po(o)?0:a}return s.costSavings=s.costAtGridPrice-s.actualCost,s})},po=r=>r.startsWith("energy")?5e-4:.005,dr=(r,{start:e,end:t})=>{if(!Array.isArray(r))return[];let s=[];for(let o of r){let a=new Date(o.start).getTime();a<e.getTime()||a>=t.getTime()||typeof o.change=="number"&&s.push({start:a,change:o.change})}return s},hr=(r,e)=>dr(r,e).reduce((t,s)=>t+s.change,0),mo=r=>({...r.reduce((t,s)=>{for(let o of Object.keys(t))t[o]+=s[o];return t},{...Ye(),costSavings:0}),..._o(r)}),_o=r=>{let e=Object.keys(H);return!r.length||!r.every(t=>e.every(s=>s in t))?{}:Object.fromEntries(e.map(t=>[t,r.reduce((s,o)=>s+o[t],0)]))};var fo=`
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
`,go=`
  .loss { color: var(--error-color, #db4437); }
  .gain { color: var(--success-color, #4caf50); }
`,L="(max-width: 767px)",$=class extends HTMLElement{static cardStyle="";static narrowQuery="";static titleKey="";_titleKey(){return this.constructor.titleKey}get _labels(){return S(this._hass)}constructor(){super(),this.attachShadow({mode:"open"}),this._state="loading",this._request=0}setConfig(e){if(e.devices!==void 0&&!Array.isArray(e.devices))throw new Error("`devices` must be a list of device keys");this._config=e,this._render()}set hass(e){this._hass=e,this._subscription?this._subscription.retry(e):this._subscribe(),this._refetchIfDevicesChanged()}connectedCallback(){this._render(),this._hass&&!this._subscription&&this._subscribe(),this._watchScreen()}disconnectedCallback(){this._subscription?.unsubscribe(),this._subscription=null,this._unfilter?.(),this._unfilter=null,this._screen?.removeEventListener?.("change",this._onScreenChange),this._screen=null}_watchScreen(){let{narrowQuery:e}=this.constructor;!e||this._screen||(this._screen=globalThis.matchMedia?.(e),this._onScreenChange??=()=>this._render(),this._screen?.addEventListener?.("change",this._onScreenChange))}_isNarrow(){return!!globalThis.matchMedia?.(L)?.matches}_subscribe(){this._subscription=Mt(this._hass,this._config?.collection_key,e=>{this._period=e,this._scheduleFetch()}),this._unfilter=Ee(this._config?.collection_key,()=>this._scheduleFetch())}_scheduleFetch(){this._fetchPending||(this._fetchPending=!0,queueMicrotask(()=>{this._fetchPending=!1,this._fetch()}))}_refetchIfDevicesChanged(){let e=this._devices().map(t=>t.key).join(",");e!==this._deviceKeys&&(this._deviceKeys=e,this._period&&this._scheduleFetch())}_devices(){let e=x(this._hass),t=this._config?.devices,s=t?e.filter(a=>t.includes(a.key)):e,o=this._filter();return s.filter(a=>Wt(a,o))}_filter(){return me(this._config?.collection_key)}_isFiltered(){return!!this._config?.devices||this._filter().kind!=="all"}async _fetch(){if(!this._hass||!this._period)return;let e=this._devices(),t=++this._request;if(await E(this._hass),e.length===0){this._state="empty",this._render();return}let s=this._isFiltered()?void 0:V(this._hass);try{let o=Ht(this._hass),[a,n]=await Promise.all([qe(this._hass,e,this._period,s,o),this._period.compare?qe(this._hass,e,this._period.compare,s):void 0]);if(t!==this._request)return;this._result=ir(a,n),this._state="ready"}catch(o){if(t!==this._request)return;this._state="error",console.error(`${this.localName}: could not load statistics`,o)}this._render()}_render(){let e=Z(this._hass);this.shadowRoot.innerHTML=`
      <style>${fo}${this.constructor.cardStyle}${go}</style>
      <ha-card>
        <div class="body" data-state="${this._state}">${this._content(e)}</div>
      </ha-card>
    `;let t=this._config?.title??this._labels[this._titleKey()];t&&this._writeHeader(t,e),this._afterRender()}_writeHeader(e,t){let s=this.shadowRoot.querySelector("ha-card"),o=this._headerChip(t);if(o===void 0){s.setAttribute("header",e);return}s.insertAdjacentHTML("afterbegin",`<div class="card-header" style="display: flex; justify-content: space-between;
         align-items: center; gap: var(--hea-space-s); padding-bottom: 0;">
        <span class="title">${m(e)}</span>
        <span class="chip">${m(o)}</span>
      </div>`)}_headerChip(){}_afterRender(){}_content(e){return this._state==="loading"?`<p class="message" role="status">${this._labels.loading}</p>`:this._state==="empty"?`<p class="message">${this._labels.no_devices}</p>`:this._state==="error"?`<p class="message">${this._labels.statistics_failed}</p>`:`${this._body(e)}${this._caption(e)}`}_caption(e){let t=this._period?.fallback?`<div class="hint">${this._labels.no_picker}</div>`:"";return`<div class="period">${this._periodLabel(e)}</div>${t}`}_periodLabel(e){let t=N(this._period,e),s=this._period?.compare;return s?h(this._labels.compared_period,{period:t,compared:N(s,e)}):t}},g=(r,e,{name:t,description:s})=>{customElements.get(r)||customElements.define(r,e),globalThis.customCards=globalThis.customCards??[],globalThis.customCards.some(o=>o.type===r)||globalThis.customCards.push({type:r,name:t,description:s})};var yo={title:"editor_title",collection_key:"editor_collection_key",devices:"editor_devices",sort_by:"editor_sort_by",layout:"editor_layout",metric:"editor_metric",group_by_floor:"editor_group_by_floor",group_by_area:"editor_group_by_area",range:"editor_range",hide_columns:"editor_hide_columns"},y=class extends HTMLElement{constructor(){super(),this.attachShadow({mode:"open"})}setConfig(e){this._config=e,this._render()}set hass(e){this._hass=e,this._render(),E(e).then(()=>this._render())}_extraSchema(){return[]}_render(){if(!this._config)return;let e=this.shadowRoot.querySelector("ha-form");e||(e=document.createElement("ha-form"),e.computeLabel=t=>S(this._hass)[yo[t.name]]??t.name,e.addEventListener("value-changed",t=>this._report(t.detail.value)),this.shadowRoot.append(e)),e.hass=this._hass,e.data=this._config,e.schema=this._schema()}_schema(){return[{name:"title",selector:{text:{}}},{name:"collection_key",selector:{text:{}}},{name:"devices",selector:{select:{multiple:!0,mode:"list",options:x(this._hass).map(e=>({value:e.key,label:e.name}))}}},...this._extraSchema()]}_report(e){this.dispatchEvent(new CustomEvent("config-changed",{detail:{config:bo({...this._config,...e})},bubbles:!0,composed:!0}))}},bo=r=>Object.fromEntries(Object.entries(r).filter(([,e])=>e!==""&&e!==void 0&&e!==null&&!(Array.isArray(e)&&e.length===0))),w=(r,e)=>{customElements.get(r)||customElements.define(r,e)};var T=class extends ${static chartTag="ha-chart-base";static bearingCard={type:"statistics-graph",entities:[]};static emptyKey="no_cost_in_period";static chartHeight="clamp(320px, 40vw, 480px)";static cardStyle=`
    ha-chart-base { display: block; --chart-max-height: none; }
  `;constructor(){super(),this._chartReady=!!customElements.get(this.constructor.chartTag)}getCardSize(){return 6}connectedCallback(){super.connectedCallback(),this._chartReady||this._loadChartComponent()}async _loadChartComponent(){let{chartTag:e,bearingCard:t}=this.constructor;customElements.whenDefined(e).then(()=>{this._chartReady=!0,this._render()});try{await(await globalThis.loadCardHelpers?.())?.createCardElement(t)}catch(s){console.warn(`${e}: could not be loaded`,s)}}_isEmpty(){return(this._result?.series??[]).length===0}_body(){return this._chartReady?this._isEmpty()?`<p class="message">${this._labels[this._emptyKey()]}</p>`:this._chartMarkup():`<p class="message">${this._labels.chart_not_loaded}</p>`}_emptyKey(){return this.constructor.emptyKey}_chartMarkup(){return'<ha-chart-base chart-type="bar"></ha-chart-base>'}_afterRender(){let e=this.shadowRoot.querySelector(this.constructor.chartTag);e&&(e.hass=this._hass,this._draw(e))}_chartHeight(){return this.constructor.chartHeight}_draw(e){e.height=this._chartHeight(),e.data=this._series(),e.options=this._options(this._chartLocale())}_chartLocale(){return Z(this._hass)}_colour({variable:e,fallback:t}){return getComputedStyle(this).getPropertyValue(e).trim()||t}};var vo=/^#([\da-f]{3}|[\da-f]{6})$/i,wo=/^rgba?\(([^)]+)\)$/i,Ve=r=>{let e=vo.exec(String(r).trim());if(e){let o=e[1];return(o.length===3?[...o].map(n=>n+n):[0,2,4].map(n=>o.slice(n,n+2))).map(n=>Number.parseInt(n,16))}let t=wo.exec(String(r).trim());if(!t)return;let s=t[1].split(/[\s,/]+/).filter(Boolean).slice(0,3).map(Number);return s.length===3&&s.every(Number.isFinite)?s:void 0},M=(r,e)=>{let t=Ve(String(r).trim());return t?`rgba(${t.join(", ")}, ${e})`:r},xo=([r,e,t])=>(.2126*r+.7152*e+.0722*t)/255,ae=r=>{let e=Ve(ko(r));return e?xo(e)>.5:!1},ko=r=>{let e=[r,r?.ownerDocument?.documentElement].filter(Boolean);for(let t of e){let s=getComputedStyle(t),o=s.getPropertyValue("--primary-text-color").trim()||s.color;if(Ve(o))return o}return""};var Se=Object.freeze({variable:"--primary-color",fallback:"#03a9f4"}),Ae=Object.freeze({variable:"--success-color",fallback:"#4caf50"}),Eo=Object.freeze({paid:"paid",would_have_paid:"would-have-paid",saved:"saved"}),Te=`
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
`,Oe=r=>{let e=typeof r=="string"?Eo[r]:void 0;return e?`<span class="swatch ${e}" aria-hidden="true"></span>`:""};var G=(r,e,t,{bold:s=!1}={})=>{let o=document.createElement("div");o.style.display="flex",o.style.justifyContent="space-between",o.style.gap="16px",s&&(o.style.fontWeight="bold");let a=document.createElement("span");a.textContent=r;let n=document.createElement("span");return n.textContent=e,n.style.fontVariantNumeric="tabular-nums",t&&(n.style.color=t),o.append(a,n),o},$o=r=>{let e=document.createElement("span");return e.style.display="inline-block",e.style.width="10px",e.style.height="10px",e.style.borderRadius="10px",e.style.marginInlineEnd="4px",e.style.verticalAlign="middle",e.style.backgroundColor=r,e},Ce=(r,e,t,s)=>{let o=G(e,t,s);return o.firstChild.prepend($o(r)),o},ne=r=>{let e=document.createElement("div");return e.textContent=r,e.style.fontWeight="bold",e.style.textAlign="center",e.style.marginBottom="4px",e},ur=r=>{let e=document.createElement("div");return e.textContent=r,e.style.marginTop="4px",e.style.maxWidth="260px",e.style.whiteSpace="normal",e.style.opacity="0.7",e};var fr="hea-cost-over-time-card",gr=`${fr}-editor`,So={hour:3600*1e3,day:1440*60*1e3},Ao=50,To=.5,Oo=(r,e)=>{if(!r.length||!e)return 0;let t=So[R(e)]??0,s=r.length>=2?r[1].start.getTime()-r[0].start.getTime():void 0;return(s?Math.min(s,t):t)/2},B={paid:{id:"paid",name:"paid",...Se},saved:{id:"saved",name:"saved",...Ae}},yr={variable:"--error-color",fallback:"#db4437"},Co={gain:{variable:"--success-color",fallback:"#4caf50"},loss:yr},Ze=r=>r.value?.[1]??0,Fo=r=>r.value?.[2],Ro=.45,Fe={id:"before",name:"compared_series",variable:"--secondary-text-color",fallback:"#727272"},Xe=class extends T{static titleKey="title_cost_over_time";static getConfigElement(){return document.createElement(gr)}_series(){let e=lr(this._result?.series??[],this._result?.period),t=this._colour(yr),s=this._labels,o=this._result?.seriesBefore,a=Oo(e,this._result?.period),n={..._r(B.paid,this._colour(B.paid),s),data:e.map(i=>pr(i,mr(i,i.actualCost,a)))},l={..._r(B.saved,this._colour(B.saved),s),data:e.map(i=>{let c=mr(i,i.costSavings,a),d=i.costSavings<0?br(t):void 0;return pr(i,c,d)})};return[...we(this._result?.gridOnly?[n]:[n,l]),...o?.length?[{id:Fe.id,name:s[Fe.name],type:"line",symbol:"none",lineStyle:{type:"dashed",width:2},itemStyle:{color:this._colour(Fe)},data:o.map(i=>[i.start.getTime()+a,i.costAtGridPrice])}]:[]]}_caption(e){return`${super._caption(e)}${this._stillAccruingNote()}`+this._accrualNote()}_stillAccruingNote(){return(this._result?.series??[]).some(e=>e.accruing)?`<div class="hint">${this._labels.still_accruing}</div>`:""}_accrualNote(){return this._devices().length!==1||!this._period||R(this._period)!=="hour"?"":`<div class="hint">${this._labels.hourly_shape_estimate}</div>`}_tooltipFor(e,t){let s=(Array.isArray(e)?e:[e]).filter(i=>i.componentSubType==="bar"),o=s.filter(i=>Ze(i)!==0);if(!o.length)return;let a=this._bucketAt(s.map(Fo).find(i=>i!==void 0)),n=document.createElement("div");n.append(ne(this._spanOf(a,t)));for(let i of o)n.append(this._tooltipRowFor(i,t));let l=s.reduce((i,c)=>i+Ze(c),0);return o.length>1&&n.append(G(this._labels.would_have_paid,u(l,t),void 0,{bold:!0})),a?.accruing&&n.append(ur(this._labels.still_accruing)),n}_tooltipRowFor(e,t){let s=Ze(e),o=e.seriesId===B.saved.id?k(s,t):"",a=o==="loss"?this._labels.lost:e.seriesName;return Ce(e.color,a,u(s,t),o?this._colour(Co[o]):void 0)}_bucketAt(e){if(e!==void 0)return(this._result?.series??[]).find(t=>t.start.getTime()===e)}_spanOf(e,t){return!e||!this._period?"":zt(e.start,R(this._period),t)}_headerChip(e){let t=this._result?.totals?.actualCost;return Number.isFinite(t)&&!this._isEmpty()?u(t,e):""}_axisBounds(){if(!this._period)return{};let{start:e,end:t}=this._period,s=new Date(t.getTime()-1);return R(this._period)==="hour"?s.setMinutes(30,0,0):(s.getHours()===0&&s.setHours(s.getHours()-1),s.setHours(0,0,0,0)),{min:e.getTime(),max:s.getTime()}}_options(e){let t=this._labels;return{xAxis:{type:"time",...this._axisBounds()},grid:{top:15,bottom:0,left:1,right:1,containLabel:!0},yAxis:{type:"value",name:j(e),nameGap:2,nameTextStyle:{align:"left"},boundaryGap:[0,0],splitNumber:5,splitLine:{show:!0},axisLabel:{formatter:s=>P(s,e),hideOverlap:!0}},tooltip:{trigger:"axis",axisPointer:{type:"shadow"},formatter:s=>this._tooltipFor(s,e)},legend:{show:!0,type:"custom",data:[B.paid,B.saved,...this._result?.seriesBefore?.length?[Fe]:[]].map(s=>({id:s.id,name:t[s.name],itemStyle:{color:this._colour(s)}}))}}}},pr=(r,e,t=void 0)=>r.accruing?{value:e,itemStyle:{...t,opacity:Ro}}:t?{value:e,itemStyle:t}:e,mr=(r,e,t)=>[r.start.getTime()+t,e,r.start.getTime()],_r=({id:r,name:e},t,s)=>({id:r,name:s[e],type:"bar",stack:"cost",barMaxWidth:Ao,itemStyle:br(t)}),br=r=>({color:M(r,To),borderColor:r,borderWidth:1}),Qe=class extends y{},Do=()=>{w(gr,Qe),g(fr,Xe,{name:"Home Energy Advisor: Cost over time",description:"What the period cost, stacked against what it would have cost at grid price."})};Do();var Re=(r,e)=>{let t=e?.statistics?.cost_savings;return!!(t&&r?.states?.[t])},vr=(r,e)=>({costSavings:r?.statistics?.cost_savings,batterySavings:r?.statistics?.battery_savings,lossesPaid:(e??[]).filter(t=>!t.untracked&&!t.upstream).filter(t=>!fe(t)).map(t=>t.statistics?.actual_cost).filter(Boolean)}),wr=(r,e)=>{let t=e?.cost_sensors??{},s=[];for(let o of r?.energy_sources??[]){if(o?.type!=="grid")continue;let a=Array.isArray(o.flow_to)?o.flow_to:[o];for(let n of a){let l=n?.stat_compensation||n?.stat_energy_to&&t[n.stat_energy_to];l&&!s.includes(l)&&s.push(l)}}return s},xr=r=>[r.costSavings,r.batterySavings,...r.lossesPaid??[],...r.exportsEarned??[]].filter(Boolean),kr=(r,e,t)=>{let s=_=>Io(r?.[_],t),o=s(e.costSavings),a=!!e.batterySavings,n=a?s(e.batterySavings):0,l=(e.lossesPaid??[]).reduce((_,f)=>_+s(f),0),i=e.exportsEarned??[],c=o-n,d=a?n-l:void 0,p=i.length?i.reduce((_,f)=>_+s(f),0):void 0;return{generationSaved:c,batterySaved:d,exportsEarned:p,total:c+(d??0)+(p??0)}},Io=(r,{start:e,end:t})=>{if(!Array.isArray(r))return 0;let s=0;for(let o of r){let a=new Date(o.start).getTime();a<e.getTime()||a>=t.getTime()||typeof o.change=="number"&&(s+=o.change)}return s};var rt="hea",Sr="Home Energy Advisor",No="mdi:home-lightning-bolt",Er=`ll-strategy-dashboard-${rt}`,$r=`ll-strategy-view-${rt}`,O=4,Ar=[{type:"custom:hea-totals-card"},{type:"custom:hea-devices-card",sort_by:"actual_cost"}],Tr=[{type:"custom:hea-cost-over-time-card"},{type:"custom:hea-sources-card",sort_by:"energy_used"}],Or=[{type:"custom:hea-device-costs-card"},{type:"custom:hea-distribution-card"},{type:"custom:hea-self-sufficiency-card"}],Lo={type:"custom:hea-installation-card"},Mo=new Set(["custom:hea-sources-card","custom:hea-self-sufficiency-card"]),De=(r,e)=>e?r.filter(t=>!Mo.has(t.type)):r,Ho={type:"custom:hea-payback-card"},Cr=(r,e)=>[...Re(r,V(r))?[Lo]:[],...e.costs?[Ho]:[]],Go=r=>({...r,grid_options:{columns:"full",rows:"auto"}}),C=(r,e)=>({type:"grid",column_span:e,cards:r.map(Go)}),Po=()=>({card:{type:"horizontal-stack",cards:[{type:"energy-date-selection",vertical_opening_direction:"up"},{type:"custom:hea-filter-card"}]},max_width:1600}),Fr=r=>({type:"sections",max_columns:O,sections:[{type:"grid",cards:[{type:"markdown",content:S(r).no_devices}]}]}),jo={type:"custom:hea-plans-card"},Bo=async r=>{try{let e=await r.callWS({type:"home_energy_advisor/list_plans"});return{plans:Array.isArray(e?.plans)&&e.plans.some(t=>!t.current),bills:(e?.bills??0)>0,costs:(e?.installation_costs??0)>0}}catch{return{plans:!1,bills:!1,costs:!1}}},Wo={type:"custom:hea-bills-card"},Rr=({plans:r,bills:e})=>[...r?[C([jo],O)]:[],...e?[C([Wo],O)]:[]],Dr=r=>({type:"sections",max_columns:O,sections:r.filter(e=>e.cards.length>0),footer:Po()}),Uo=(r,e)=>{if(x(r).length===0)return Fr(r);let t=oe(r);return Dr([C(Ar,O),C(De(Tr,t),O/2),C(De([...Or,...Cr(r,e)],t),O/2),...Rr(e)])},[zo,Ko]=Ar,[Yo,qo]=Tr,[Vo,Zo,Xo]=Or,Je=(r,{path:e,titleKey:t,icon:s},o)=>({...Dr(o),path:e,title:S(r)[t],icon:s}),Qo=(r,e)=>{if(x(r).length===0)return[Fr(r)];let t=oe(r),s=Cr(r,e),o=[Je(r,{path:"summary",titleKey:"tab_summary",icon:"mdi:view-dashboard"},[C([zo],O),C([Yo,...s],O/2),C(De([Zo,Xo],t),O/2)]),Je(r,{path:"devices",titleKey:"tab_devices",icon:"mdi:format-list-bulleted"},[C([Ko],O),C([Vo],O/2),C(De([qo],t),O/2)])];return(e.plans||e.bills)&&o.push(Je(r,{path:"tariffs",titleKey:"tab_tariffs",icon:"mdi:cash-multiple"},Rr(e))),o},Ir=async r=>{let[,e]=await Promise.all([E(r),Bo(r)]);return e},et=class extends HTMLElement{static async generate(e,t){return{views:Qo(t,await Ir(t))}}static noEditor=!0;static getCreateSuggestions(){return{title:Sr,icon:No}}},tt=class extends HTMLElement{static async generate(e,t){return Uo(t,await Ir(t))}},Jo=r=>{globalThis.customStrategies=globalThis.customStrategies??[],globalThis.customStrategies.some(e=>e.type===r.type)||globalThis.customStrategies.push(r)},ea=()=>{customElements.get(Er)||customElements.define(Er,et),customElements.get($r)||customElements.define($r,tt),Jo({type:rt,strategyType:"dashboard",name:Sr,description:"What each device cost to run, and what solar and the battery saved."})};ea();var st=Object.keys(A),ta=Object.keys(H),Nr=r=>{let e=new Map;for(let t of r){if(!t.upstream)continue;let s=e.get(t.upstream);s?s.push(t):e.set(t.upstream,[t])}return e},ot=(r,e)=>({...r,key:`${r.key}${ra}`,name:`${r.name} ${e.device_untracked}`,upstream:r.key,untracked:!1,gross:!1,residualOf:r.key}),ra="__untracked",Lr=(r,e)=>r.gross&&st.every(t=>!r[t])?[]:[ot(r,e)],sa=r=>{let e=Object.fromEntries(st.map(t=>[t,0]));for(let t of r)for(let s of st)e[s]+=t[s]??0;for(let t of ta)e[t]=r.every(s=>typeof s[t]=="number")?r.reduce((s,o)=>s+o[t],0):void 0;return e.costSavings=e.costAtGridPrice-e.actualCost,e},Ie=(r,e)=>{let t=Nr(r);return t.size===0?r:r.flatMap(s=>t.has(s.key)?Lr(s,e):[s])},Mr=(r,e,t=s=>s)=>{let s=Nr(r);if(s.size===0)return t(r).map(a=>({device:a,depth:0}));let o=(a,n)=>{if(!s.has(a.key))return[{device:a,depth:n}];let i=t([...s.get(a.key),...Lr(a,e)]).flatMap(d=>o(d,n+1)),c=i.filter(d=>!d.device.subtotal).map(d=>d.device);return[{device:{...a,...sa(c),subtotal:!0},depth:n},...i]};return t(r.filter(a=>!a.upstream)).flatMap(a=>o(a,0))};var D=Object.freeze(["#0072b2","#e69f00","#009e73","#cc79a7","#56b4e9","#d55e00","#8c6bb1","#3d9970"]),oa=Object.freeze(["#4b46b3","#8d9b1f","#00a2ab","#b07ad2","#7fa0ee","#a8761b","#b26596","#5b8f3f"]),at=Object.freeze([D,oa]),xi=D.length*at.length,ie=Object.freeze({variable:"--secondary-text-color",fallback:"#8a8a8a"}),le=r=>{let e=(r??[]).filter(t=>!t.untracked).map(t=>t.key).sort(aa);return new Map(e.map((t,s)=>{let o=Math.floor(s/D.length)%at.length;return[t,at[o][s%D.length]]}))},aa=(r,e)=>r===e?0:r<e?-1:1;var Ne=(r,e,t)=>{let s=r<0?e.lost_share:e.saved_share;return h(s,{percent:re(Math.abs(r),t)})},na=({costSavings:r,costAtGridPrice:e})=>{if(!(!Number.isFinite(r)||!Number.isFinite(e))&&!(e<=0))return r/e},ge=[{at:0,hue:3,light:48,dark:62},{at:.5,hue:35,light:46,dark:68},{at:1,hue:142,light:31,dark:76}],Hr={light:85,dark:70},ia=.7,Gr=(r,e,t)=>r+(e-r)*t,la=.6,ca=(r,e)=>{let t=ge.findIndex(l=>r<=l.at);if(t<=0)return{hue:ge[0].hue,lightness:ge[0][e]};let s=ge[t-1],o=ge[t],a=(r-s.at)/(o.at-s.at),n=t===1?a:a**la;return{hue:Gr(s.hue,o.hue,n),lightness:Gr(s[e],o[e],a)}},Pr=.05,W=r=>Math.round(r*10)/10,nt=(r,{dark:e=!1,weight:t=1}={})=>{let s=e?"dark":"light",{hue:o,lightness:a}=ca(Math.min(1,Math.max(0,r)),s),n=Hr[s]*t**ia;return{text:`hsl(${W(o)}, ${W(n)}%, ${W(a)}%)`,edge:`hsla(${W(o)}, ${W(Hr[s])}%, ${W(a)}%, ${W(t)})`}},Le=(r,{dark:e=!1}={})=>{let t=o=>Math.max(0,o?.costAtGridPrice??0),s=Math.max(0,...(r??[]).map(t));return o=>{let a=na(o??{});if(a===void 0||s<=0)return;let n=Math.min(1,t(o)/s),l=n*(1+Pr)/(n+Pr);return{rate:a,...nt(a,{dark:e,weight:l})}}};var Yr="hea-device-costs-card",qr=`${Yr}-editor`,jr={variable:"--error-color",fallback:"#db4437"},da={variable:"--secondary-text-color",fallback:"#727272"},ha="earlier-period",ua=["auto","vertical","horizontal"],pa="paid",it="saved",Br="before",ma=30,_a=46,fa=64,ga=240,ya=24,ba=12,va=2,wa=10,xa=300,ka=120,Ea="40vw",$a={left:8,right:16,top:8,bottom:28,containLabel:!0},Wr=1.5,Ur=.8,zr=.45,Kr=.22,Sa=/:(?:paid|saved|before)$/,Aa={gain:{variable:"--success-color",fallback:"#4caf50"},loss:{variable:"--error-color",fallback:"#db4437"}},Ta=(r,e,t,s,o,a,n)=>{let l=document.createElement("div");if(l.append(ne(e),G(s.paid,u(r.actualCost,t))),!n){let d=k(r.costSavings,t);l.append(G(r.costSavings<0?s.lost:s.saved,u(r.costSavings,t),d?o(d):void 0),G(s.would_have_paid,u(r.costAtGridPrice,t)));let p=Oa(a,t,s);p&&l.append(p)}let i=Ca(r,t,s,o);i&&l.append(i);let c=Fa(r,t,s);return c&&l.append(c),l},Oa=(r,e,t)=>{if(!r)return;let s=document.createElement("div");return s.style.marginTop="4px",s.style.color=r.text,s.textContent=Ne(r.rate,t,e),s},Ca=(r,e,t,s)=>{let o=r.before?.actualCost;if(!Number.isFinite(o)||!Number.isFinite(r.actualCost))return;let a=r.actualCost-o,n=Q("actualCost",a,e);return G(t.change,h(t.compared,{change:X(a,e),before:u(o,e)}),n?s(n):void 0)},Fa=({costFloor:r,costCeiling:e},t,s)=>{if(![r,e].every(a=>Number.isFinite(a)))return;let o=document.createElement("div");return o.style.marginTop="4px",o.style.opacity="0.75",o.textContent=h(s.range_device,{range:J([r,e],t)}),o},lt=class extends T{static titleKey="title_device_costs";static narrowQuery=L;static getConfigElement(){return document.createElement(qr)}_isEmpty(){return this._ranked().every(e=>!e.costAtGridPrice&&!e.actualCost)}_caption(e){let t=super._caption(e);return this._isEmpty()?t:`${t}<div class="hint">${this._labels.device_costs_note}</div>`}_ranked(){return Ie(this._result?.devices??[],this._labels).sort((e,t)=>t.actualCost-e.actualCost||e.name.localeCompare(t.name))}_colourFor(e){if(e.untracked)return this._colour(ie);let t=e.residualOf??e.key;return this._colours().get(t)??D[0]}_colours(){return le(x(this._hass))}_verdicts(){return Le(this._ranked(),{dark:ae(this)})}_sideways(){let e=this._config?.layout;return e==="horizontal"?!0:e==="vertical"?!1:this._isNarrow()}_comparing(){return this._ranked().some(e=>e.before)}_series(){let e=this._sideways()?this._sidewaysSeries():this._standingSeries();return we(this._result?.gridOnly?e.filter(({id:t})=>t!==it&&!t.endsWith(`:${it}`)):e)}_sidewaysSeries(){let e=this._ranked(),t=this._colour(jr),s=this._labels,o=a=>this._colourFor(a);return[{id:pa,name:s.paid,type:"bar",stack:"cost",data:e.map(a=>({value:a.actualCost,itemStyle:{color:M(o(a),Ur)}}))},{id:it,name:s.saved,type:"bar",stack:"cost",data:e.map(a=>{let n=a.costSavings<0?t:o(a);return{value:a.costSavings,itemStyle:{color:M(n,Kr),borderColor:n,borderWidth:Wr}}})},...this._comparing()?[{id:Br,name:s.compared_series,type:"bar",stack:"earlier",data:e.map(a=>({value:a.before?a.before.actualCost:null,itemStyle:{color:M(o(a),zr)}}))}]:[]]}_standingSeries(){let e=this._colour(jr);return this._ranked().flatMap(t=>{let s=this._colourFor(t),o=t.costSavings<0?e:s,a=t.name;return[{id:`${t.key}:paid`,name:a,type:"bar",stack:t.key,itemStyle:{color:M(s,Ur)},data:[t.actualCost]},{id:`${t.key}:saved`,name:a,type:"bar",stack:t.key,itemStyle:{color:M(o,Kr),borderColor:o,borderWidth:Wr},data:[t.costSavings]},...t.before?[{id:`${t.key}:before`,name:a,type:"bar",stack:`${t.key}:before`,itemStyle:{color:M(s,zr)},data:[t.before.actualCost]}]:[]]})}_tooltipFor({seriesId:e,dataIndex:t},s){let o=this._ranked(),a=this._sideways()?o[t]:o.find(n=>n.key===String(e??"").replace(Sa,""));return a?Ta(a,a.name,s,this._labels,n=>this._colour(Aa[n]),this._verdicts()(a),this._result?.gridOnly):void 0}_earlierKey(){if(!this._comparing())return[];let e=this._labels.compared_series,t={color:this._colour(da)};return this._sideways()?[{id:Br,name:e,itemStyle:t}]:[{id:ha,secondaryIds:this._ranked().filter(s=>s.before).map(s=>`${s.key}:before`),name:e,itemStyle:t}]}_chartHeight(){if(this._sideways()){let t=this._ranked().length,s=this._comparing()?_a:ma;return`${Math.max(ga,fa+t*s)}px`}let e=xa+this._legendHeight();return`clamp(${e}px, ${Ea}, ${e+ka}px)`}_legendHeight(){let e=Math.min(this._ranked().length,wa)+this._earlierKey().length;return Math.ceil(e/va)*ya+ba}_options(e){return this._sideways()?this._sidewaysOptions(e):this._standingOptions(e)}_sidewaysOptions(e){let t=this._earlierKey();return{xAxis:{type:"value",name:j(e),axisLabel:{formatter:s=>P(s,e),hideOverlap:!0}},yAxis:{type:"category",data:this._ranked().map(s=>s.name),inverse:!0},grid:$a,tooltip:{trigger:"item",formatter:s=>this._tooltipFor(s,e)},...t.length?{legend:{show:!0,type:"custom",data:t}}:{}}}_standingOptions(e){return{xAxis:{type:"category",data:[N(this._period,e)]},yAxis:{type:"value",name:j(e),nameGap:2,nameTextStyle:{align:"left"},axisLabel:{formatter:t=>P(t,e),hideOverlap:!0}},tooltip:{trigger:"item",formatter:t=>this._tooltipFor(t,e)},legend:{show:!0,type:"custom",data:[...this._ranked().map(t=>({id:`${t.key}:paid`,secondaryIds:[`${t.key}:saved`,...t.before?[`${t.key}:before`]:[]],name:t.name,itemStyle:{color:this._colourFor(t)}})),...this._earlierKey()]}}}},ct=class extends y{_extraSchema(){return[{name:"layout",selector:{select:{mode:"dropdown",options:ua}}}]}},Ra=()=>{w(qr,ct),g(Yr,lt,{name:"Home Energy Advisor: Device costs (chart)",description:"What each device cost over the selected period, dearest first."})};Ra();var ye=`${Te}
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
`,Da=(r,e,t,s)=>(r==="costSavings"?k(t,s):Q(e,t,s))??"",dt=({classes:r=[],styles:e=[]})=>{let t=r.filter(Boolean),s=e.filter(Boolean);return(t.length?` class="${t.join(" ")}"`:"")+(s.length?` style="${s.join("; ")}"`:"")},Vr=r=>r?`box-shadow: inset ${Ia} 0 0 ${r.edge}`:"",Ia="4px",U=class extends ${static columns=[];static sorts={};static defaultSort="";static cardStyle=ye;setConfig(e){let{sorts:t}=this.constructor;if(e.sort_by!==void 0&&!(e.sort_by in t))throw new Error(`\`sort_by\` must be one of: ${Object.keys(t).join(", ")}`);super.setConfig(e)}getCardSize(){return 3+Math.ceil((this._result?.devices.length??3)/2)}_columns(){return this.constructor.columns}_summedColumns(){return this._columns()}_body(e){let t=this._columns(),s=this._verdictScale();return`
      <div class="scroll">
        <table>
          <thead><tr>${t.map(o=>this._heading(o,e)).join("")}</tr></thead>
          <tbody>${this._ranked().map(({device:o,depth:a})=>this._row(o,e,s,a)).join("")}</tbody>
          <tfoot>${this._total(e,s)}</tfoot>
        </table>
      </div>`}_verdictScale(){if(this._columns().some(e=>e.carriesVerdict))return Le(this._result?.devices??[],{dark:ae(this)})}_heading({label:e},t){let s=this._labels;if(typeof e!="function")return`<th>${Oe(e)}${s[e]}</th>`;let{text:o,unit:a}=e(t,s);return`<th>${o} <span class="unit">${m(a)}</span></th>`}_rank(e){let{sorts:t,defaultSort:s}=this.constructor,{field:o}=t[this._config?.sort_by??s];return[...e].sort((a,n)=>n[o]-a[o]||a.name.localeCompare(n.name))}_ranked(){return Mr(this._result?.devices??[],this._labels,e=>this._rank(e))}_row(e,t,s,o){return`<tr${e.subtotal?' class="subtotal"':""}>${this._columns().map(n=>this._cell(n,e,t,s?.(e),o)).join("")}</tr>`}_cell(e,t,s,o,a){let{field:n,derive:l,format:i,reveal:c}=e;if(!i)return`<th scope="row"${dt({classes:[a?"inside":""],styles:[a?`--depth: ${a}`:"",Vr(o)]})}>${m(t.name)}</th>`;let d=l?l(t):t[n],p=this._revealed(i(d,s),c?.(t,s,this._labels));return`<td${this._figureAttributes(e,d,o,s)}>${p}</td>`}_figureAttributes({field:e,tone:t,muted:s,carriesVerdict:o},a,n,l){let i=o?this._verdictOn(n,l):null;return dt({classes:[Da(e,t,a,l),s?"muted":""],styles:[i?.style]})+(i?` title="${m(i.title)}"`:"")}_revealed(e,t){return t?`<span class="reveal" tabindex="0" aria-label="${m(t.label)}">${e}<span class="revealed" aria-hidden="true">${m(t.text)}</span></span>`:e}_total(e,t){let s=this._sumOfShown(),o=t?.(s);return`<tr>${this._columns().map(n=>{let{field:l,derive:i,format:c}=n;if(!c)return`<th scope="row"${dt({styles:[Vr(o)]})}>${this._labels.total}</th>`;let d=i?i(s):s[l];return`<td${this._figureAttributes(n,d,o,e)}>${c(d,e)}</td>`}).join("")}</tr>`}_verdictOn(e,t){return e?{style:`color: ${e.text}`,title:Ne(e.rate,this._labels,t)}:null}_sumOfShown(){let e=[...new Set(this._summedColumns().flatMap(({field:n,fields:l,derive:i,format:c})=>c?i?l??[]:n?[n]:[]:[]))],t=Ie(this._result?.devices??[],this._labels),s=Object.fromEntries(this._summedColumns().flatMap(({fields:n,field:l,readField:i})=>i?(n??[l]).map(c=>[c,i]):[])),o=n=>t.reduce((l,i)=>{for(let c of e){let d=n(i);l[c]+=s[c]?s[c](d,c):d[c]}return l},Object.fromEntries(e.map(l=>[l,0]))),a=o(n=>n);return t.length>0&&t.every(n=>n.before)&&(a.before=o(n=>n.before)),a}},Me=(r,e)=>[{name:"sort_by",selector:{select:{mode:"dropdown",options:Object.entries(r).map(([t,{label:s}])=>({value:t,label:e[s]}))}}}];var Zr="hea-devices-card",Xr=`${Zr}-editor`,Na=({actualCost:r,energyUsed:e})=>e>0?r/e:void 0,Qr=r=>Object.values(H).every(e=>e in(r.statistics??{})),Jr=r=>({field:r,fields:[r],derive:e=>!e.statistics||fe(e)?e[r]:void 0}),es={...Jr("costAtGridPrice"),key:"would_have_paid",label:"would_have_paid",format:u,muted:!0},ts={...Jr("costSavings"),key:"saved",label:"saved",format:u},ce={key:"range",fields:["costFloor","costCeiling"],derive:({costFloor:r,costCeiling:e})=>[r,e],label:"range_column",format:J,readField:(r,e)=>Number.isFinite(r[e])?r[e]:r.actualCost},rs={key:"change",fields:["actualCost"],derive:({actualCost:r,before:e})=>e&&Number.isFinite(r)&&Number.isFinite(e.actualCost)?r-e.actualCost:void 0,label:"change",format:X,tone:"actualCost"},He={field:"actualCost",label:"paid",format:u,carriesVerdict:!0,reveal:(r,e)=>{if(!Qr(r)||!ce.fields.every(s=>Number.isFinite(r[s])))return null;let t=J(ce.derive(r),e);return{text:t,label:`${u(r.actualCost,e)} (${t})`}}},ht={key:"could_have_earned",field:"forgoneExport",label:"forgone_column",format:u,muted:!0},ut=[{field:"name",label:"device"},{key:"energy",field:"energyUsed",label:"energy",format:b},He,rs,ce,es,ts,ht,{key:"rate",derive:Na,label:(r,e)=>({text:e.rate,unit:ee(r)}),format:te}],ss=ut.filter(r=>r.key),os={actual_cost:{field:"actualCost",label:"paid"},cost_at_grid_price:{field:"costAtGridPrice",label:"would_have_paid"},cost_savings:{field:"costSavings",label:"saved"},energy_used:{field:"energyUsed",label:"energy_used"}},pt=class extends U{static titleKey="title_devices";static columns=ut;static sorts=os;static defaultSort="actual_cost";static narrowQuery=L;static cardStyle=`${U.cardStyle}
    .disclosure {
      margin-top: var(--hea-space-m);
      color: var(--secondary-text-color);
      font-size: 0.8em;
    }
  `;static getConfigElement(){return document.createElement(Xr)}setConfig(e){let t=e.hide_columns,s=ss.map(o=>o.key);if(t!==void 0&&(!Array.isArray(t)||t.some(o=>!s.includes(o))))throw new Error(`\`hide_columns\` must be a list of: ${s.join(", ")}`);super.setConfig(e)}_hidden(){return new Set(this._config?.hide_columns??[])}_columns(){let e=this._hidden();return this._fillable().filter(t=>!e.has(t.key))}_summedColumns(){return this._fillable()}_fillable(){let e=this._rangeAsColumn(),t=new Set;e||t.add(ce),this._showsForgone()||t.add(ht),this._hasComparison()||t.add(rs);let s=!!this._result?.gridOnly;return s&&(t.add(es),t.add(ts)),ut.filter(o=>!t.has(o)).map(o=>{if(o!==He)return o;let a=e?{...He,reveal:void 0}:He;return s?{...a,carriesVerdict:!1}:a})}_rangeAsColumn(){if(this._hidden().has(ce.key))return!1;let e=this._config?.range;return(e==="column"||e!=="rollover"&&!this._isNarrow())&&this._hasEveryBound()}_showsForgone(){return this._hasForgone()&&!this._isNarrow()}_hasComparison(){return(this._result?.devices??[]).some(e=>e.before)}_hasForgone(){return(this._result?.devices??[]).some(e=>(e.forgoneExport??0)>0)}_hasEveryBound(){let e=(this._result?.devices??[]).filter(Qr);return e.length>0&&e.every(t=>ce.fields.every(s=>Number.isFinite(t[s])))}_body(e){return`${super._body(e)}${this._disclosure(e)}`}_disclosure(e){let t=[this._rangeDisclosure(e),this._forgoneNote()].filter(Boolean);return t.length?`<div class="disclosure">${t.join(" ")}</div>`:""}_forgoneNote(){return!this._hasForgone()||this._hidden().has(ht.key)?"":this._showsForgone()?this._labels.forgone_note:this._labels.forgone_hidden_note}_rangeDisclosure(e){if(this._hasEveryBound())return this._rangeNote();let t=this._result?.wholeHome;if(!t)return"";let s=J([t.costFloor,t.costCeiling],e);return h(this._labels.range_whole_home,{range:s})}_rangeNote(){return this._rangeAsColumn()?this._labels.range_note:this._labels.range_note_rollover}},mt=class extends y{_extraSchema(){let e=S(this._hass);return[...Me(os,e),{name:"range",selector:{select:{mode:"dropdown",options:[{value:"auto",label:e.editor_range_auto},{value:"rollover",label:e.editor_range_rollover},{value:"column",label:e.editor_range_column}]}}},{name:"hide_columns",selector:{select:{multiple:!0,mode:"list",options:ss.map(({key:t,label:s})=>({value:t,label:e[typeof s=="function"?"rate":s]}))}}}]}},La=()=>{w(Xr,mt),g(Zr,pt,{name:"Home Energy Advisor: Devices",description:"Every tracked device over the selected period, ordered by what it cost."})};La();var be="household",de=Object.freeze({source:0,household:1,floor:2,area:3,device:4}),as=Object.freeze({cost:{field:"actualCost",sources:null},energy:{field:"energyUsed",sources:[{id:"grid",field:"energyFromGrid",variable:"--energy-grid-consumption-color",fallback:"#488fc2"},{id:"generation",field:"energyFromGeneration",variable:"--energy-solar-color",fallback:"#ff9800"},{id:"battery",field:"energyFromBattery",variable:"--energy-battery-out-color",fallback:"#4db6ac"}]}}),Ma=r=>{let e=le(r);return t=>t.untracked?ie.fallback:e.get(t.key)??D[0]},Ha=({fallback:r})=>r,cs=(r,e,{metric:t="cost",colour:s=Ha,deviceColour:o=Ma(r),groupByFloor:a=!0,groupByArea:n=!0}={})=>{let{field:l,sources:i}=as[t]??as.cost,c=Ga(r,l).filter(v=>v.value>0);if(c.length===0)return{nodes:[],links:[]};let d=c.reduce((v,pe)=>v+pe.value,0),p=ja(c,{groupByFloor:a,groupByArea:n}),_=Ba(c,e,o),f=Wa(i,r.filter(v=>v[l]>0),e,s);return{nodes:[...f,{id:be,label:e.household,value:d,index:de.household},...p.nodes,..._.nodes],links:[...f.map(v=>({source:v.id,target:be,value:v.value})),...p.links,..._.links]}},Ga=(r,e)=>{let t=new Map(r.map(n=>[n.key,n])),s=new Map,o=[];for(let n of r){let l=Pa(n,t);l?s.has(l.key)?s.get(l.key).push(n):s.set(l.key,[n]):o.push(n)}let a=n=>{let l=Math.max(n[e]??0,0),i=(s.get(n.key)??[]).map(a).filter(c=>c.value>0);return{device:n,own:l,inside:i,value:i.reduce((c,d)=>c+d.value,l)}};return o.map(a)},Pa=(r,e)=>{let t=e.get(r.upstream);if(!t)return null;let s=new Set;for(let o=t;o;o=e.get(o.upstream)){if(o.key===r.key)return null;if(s.has(o.key))break;s.add(o.key)}return t},ja=(r,{groupByFloor:e,groupByArea:t})=>{let s=new Map,o=new Map,a=[];return r.forEach(({device:n,value:l})=>{let i=e&&n.floorId?ns(s,n.floorId,n.floorName):null,c=t&&n.areaId?ns(o,n.areaId,n.areaName):null;i&&(i.value+=l),c&&(c.value+=l,c.floorId??=i?.id??null),a.push({source:Ua(c,i),target:z(n),value:l})}),{nodes:[...ls(s,"floor_",de.floor),...ls(o,"area_",de.area)],links:[...za(s,o),...a]}},Ba=(r,e,t)=>{let s=de.device+ds(r),o=[],a=[],n=(l,i)=>{let{device:c,own:d,inside:p,value:_}=l,f=p.length>0;if(o.push({id:z(c),label:c.name,value:_,index:f?de.device+i:s,color:t(c),...is(c)}),!!f&&(p.forEach(v=>{a.push({source:z(c),target:z(v.device),value:v.value}),n(v,i+1)}),d>0)){let v=ot(c,e);o.push({id:z(v),label:v.name,value:d,index:s,color:t(c),...is(c)}),a.push({source:z(c),target:z(v),value:d})}};return r.forEach(l=>n(l,0)),{nodes:o,links:a}},ds=r=>r.reduce((e,t)=>t.inside.length>0?Math.max(e,1+ds(t.inside)):e,0),z=r=>`device_${r.key}`,Wa=(r,e,t,s)=>(r??[]).map(o=>({id:`source_${o.id}`,label:t[o.id],value:e.reduce((a,n)=>a+(n[o.field]??0),0),index:de.source,color:s(o)})).filter(o=>o.value>0),ns=(r,e,t)=>(r.has(e)||r.set(e,{id:e,name:t||e,value:0}),r.get(e)),Ua=(r,e)=>r?`area_${r.id}`:e?`floor_${e.id}`:be,is=r=>{let e=r.statistics?.actual_cost;return e?{entityId:e}:{}},ls=(r,e,t)=>[...r.values()].map(s=>({id:`${e}${s.id}`,label:s.name,value:s.value,index:t})),za=(r,e)=>[...[...r.values()].map(t=>({source:be,target:`floor_${t.id}`,value:t.value})),...[...e.values()].map(t=>({source:t.floorId?`floor_${t.floorId}`:be,target:`area_${t.id}`,value:t.value}))];var hs="hea-distribution-card",us=`${hs}-editor`,ve={cost:{titleKey:"title_distribution",emptyKey:"no_cost_in_period",format:u},energy:{titleKey:"title_distribution_energy",emptyKey:"no_energy_in_period",format:b}},Ka="400px",Ya=88,qa=240,Va=["auto","horizontal","vertical"],_t=Object.freeze({group_by_floor:!0,group_by_area:!0}),ft=class extends T{static titleKey="title_distribution";static chartTag="ha-sankey-chart";static bearingCard={type:"energy-sankey"};static narrowQuery=L;static cardStyle=`
    ha-sankey-chart { display: block; min-height: 240px; }
  `;static getConfigElement(){return document.createElement(us)}_isEmpty(){return this._layout().nodes.length===0}_verticalHeight({nodes:e}){let t=new Set(e.map(s=>s.index)).size;return`${Math.max(qa,t*Ya)}px`}_metric(){return ve[this._config?.metric]?this._config.metric:"cost"}_titleKey(){return ve[this._metric()].titleKey}_emptyKey(){return ve[this._metric()].emptyKey}_layout(){let e=le(x(this._hass));return cs(this._result?.devices??[],this._labels,{metric:this._metric(),groupByFloor:this._config?.group_by_floor??_t.group_by_floor,groupByArea:this._config?.group_by_area??_t.group_by_area,colour:t=>this._colour(t),deviceColour:t=>t.untracked?this._colour(ie):e.get(t.key)??D[0]})}_chartMarkup(){return"<ha-sankey-chart></ha-sankey-chart>"}_draw(e){e.data=this._layout(),e.vertical=this._isVertical(),e.style.height=this._isVertical()?this._verticalHeight(e.data):Ka;let t=this._chartLocale(),{format:s}=ve[this._metric()];e.valueFormatter=o=>s(o,t),this.toggleAttribute("data-vertical",e.vertical)}_isVertical(){let e=this._config?.layout;return e==="vertical"?!0:e==="horizontal"?!1:this._isNarrow()}},gt=class extends y{_extraSchema(){return[{name:"metric",selector:{select:{mode:"dropdown",options:Object.keys(ve)}}},{name:"layout",selector:{select:{mode:"dropdown",options:Va}}},{name:"group_by_floor",selector:{boolean:{}}},{name:"group_by_area",selector:{boolean:{}}}]}setConfig(e){super.setConfig({..._t,...e})}},Za=()=>{w(us,gt),g(hs,ft,{name:"Home Energy Advisor: Cost distribution",description:"Where the period's cost went, by floor, room, circuit and device."})};Za();var ps="hea-filter-card",ms=`${ps}-editor`,Xa=[{kind:"area",label:"filter_rooms",id:"areaId",name:"areaName"},{kind:"floor",label:"filter_floors",id:"floorId",name:"floorName"}],K=({kind:r,id:e})=>`${r}:${e??""}`,Qa=r=>{let[e,t]=[r.slice(0,r.indexOf(":")),r.slice(r.indexOf(":")+1)];return{kind:e,id:t===""?null:t}},yt=class extends HTMLElement{constructor(){super(),this.attachShadow({mode:"open"})}setConfig(e){this._config=e,this._render()}set hass(e){this._hass=e,E(e).then(()=>this._renderIfChanged()),this._renderIfChanged()}getCardSize(){return 1}static getConfigElement(){return document.createElement(ms)}connectedCallback(){this._render(),this._unfilter??=Ee(this._config?.collection_key,()=>this._renderIfChanged())}_signature(){return JSON.stringify([this._allDevices().map(e=>[e.key,e.name,e.areaId,e.areaName,e.floorId,e.floorName,e.labels]),K(me(this._config?.collection_key)),this._labels.filter_rooms])}_renderIfChanged(){this._signature()!==this._drawn&&this._render()}disconnectedCallback(){this._unfilter?.(),this._unfilter=null}get _labels(){return S(this._hass)}_devices(){return x(this._hass).filter(e=>!e.untracked)}_allDevices(){return x(this._hass)}_optionsFor({kind:e,id:t,name:s},o){let a=new Map,n=!1;for(let i of o)i[t]?a.set(i[t],i[s]??i[t]):n=!0;let l=[...a.entries()].map(([i,c])=>({value:K({kind:e,id:i}),text:c})).sort((i,c)=>i.text.localeCompare(c.text));return n&&l.push({value:K({kind:e,id:null}),text:this._labels.filter_unfiled}),l}_labelOptions(e){let t=Gt(this._hass);return[...new Set(e.flatMap(o=>o.labels??[]))].map(o=>({value:K({kind:"label",id:o}),text:t[o]??o})).sort((o,a)=>o.text.localeCompare(a.text))}_deviceOptions(){return this._allDevices().map(e=>({value:K({kind:"device",id:e.key}),text:e.name})).sort((e,t)=>e.text.localeCompare(t.text))}_groups(){let e=this._devices(),t=Xa.map(o=>({label:this._labels[o.label],options:this._optionsFor(o,e)})),s=this._labelOptions(e);return s.length&&t.push({label:this._labels.filter_labels,options:s}),t.push({label:this._labels.filter_devices,options:this._deviceOptions()}),t.filter(o=>o.options.length>0)}_render(){let e=this._labels,t=this._devices();this._drawn=this._signature();let s=t.length?this._control(e):`<p class="message">${e.no_devices}</p>`;this.shadowRoot.innerHTML=`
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
    `;let o=this.shadowRoot.querySelector("select");o&&(o.value=K(me(this._config?.collection_key)),o.addEventListener("change",()=>Bt(this._config?.collection_key,Qa(o.value))))}_control(e){let t=this._groups().map(s=>`<optgroup label="${m(s.label)}">${s.options.map(o=>`<option value="${m(o.value)}">${m(o.text)}</option>`).join("")}</optgroup>`).join("");return`<div class="body">
      <span class="label">${e.title_filter}</span>
      <select>
        <option value="${K({kind:"all",id:null})}">${m(e.filter_everything)}</option>
        ${t}
      </select>
    </div>`}},bt=class extends y{},Ja=()=>{w(ms,bt),g(ps,yt,{name:"Home Energy Advisor: Filter",description:"Narrow every Home Energy Advisor card on the page to a room, a floor, a label or one device."})};Ja();var _s="hea-installation-card",fs=`${_s}-editor`,en=[{key:"generationSaved",label:"generation_saved"},{key:"batterySaved",label:"battery_saved"},{key:"exportsEarned",label:"exports_earned"}],vt=class extends ${static titleKey="title_installation";static cardStyle=`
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
  `;static getConfigElement(){return document.createElement(fs)}getCardSize(){return 4}async _fetch(){if(!this._hass||!this._period)return;let e=++this._request;await E(this._hass);let t=V(this._hass);if(!Re(this._hass,t)){this._state="empty",this._render();return}try{let s={...vr(t,x(this._hass)),exportsEarned:await this._exportStatistics()},o=await this._hass.callWS({type:"recorder/statistics_during_period",start_time:this._period.start.toISOString(),end_time:this._period.end.toISOString(),statistic_ids:xr(s),period:R(this._period),types:["change"]});if(e!==this._request)return;this._earned=kr(o,s,this._period),this._state="ready"}catch(s){if(e!==this._request)return;this._state="error",console.error(`${this.localName}: could not load statistics`,s)}this._render()}async _exportStatistics(){try{let[e,t]=await Promise.all([this._hass.callWS({type:"energy/get_prefs"}),this._hass.callWS({type:"energy/info"})]);return wr(e,t)}catch{return[]}}_content(e){return this._state==="empty"?`<p class="message">${this._labels.no_installation}</p>`:super._content(e)}_body(e){let t=this._earned;return`
      <div class="parts">
        ${en.filter(({key:o})=>t?.[o]!==void 0).map(({key:o,label:a})=>this._line("part",o,this._labels[a],e)).join("")}
        ${this._line("total","total",this._labels.total,e)}
      </div>
      <div class="hint">${this._labels.installation_note}</div>`}_line(e,t,s,o){let a=this._earned?.[t],n=k(a,o);return`
      <div class="${e}">
        <span class="label">${s}</span>
        <span class="value${n?` ${n}`:""}" data-figure="${t}">${u(a,o)}</span>
      </div>`}},wt=class extends y{},tn=()=>{w(fs,wt),g(_s,vt,{name:"Home Energy Advisor: What your installation earned",description:"What your generation, battery and exports earned over the selected period, for the whole home."})};tn();var rn="hea-payback-card",sn="home_energy_advisor/payback",Ge={spent:{id:"spent",name:"payback_spent",...Se},recovered:{id:"recovered",name:"payback_recovered",...Ae}},he=r=>new Date(`${r}T00:00`),on={paid_back:"payback_paid_back",projected:"payback_projected",not_on_course:"payback_not_on_course",too_soon:"payback_too_soon",unpriced:"payback_unpriced_year"},an={no_plan:"payback_no_plan",no_data:"payback_no_data",not_priced:"payback_not_priced"},xt=class extends T{static titleKey="title_payback";static cardStyle=`${T.cardStyle}
    .figures { display: flex; flex-direction: column; gap: var(--hea-space-s); }
    .line {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: var(--hea-space-m);
    }
    .label { color: var(--secondary-text-color); }
    .value { white-space: nowrap; }
    .part { padding-left: var(--hea-space-l); font-size: 0.9em; }
    .remaining {
      margin-top: var(--hea-space-s);
      padding-top: var(--hea-space-s);
      border-top: 1px solid var(--divider-color);
      font-weight: 500;
    }
    .remaining .value { font-size: 1.4em; }
    .outlook { margin: var(--hea-space-m) 0 0; }
    .notes {
      margin: var(--hea-space-m) 0 0;
      padding-left: var(--hea-space-l);
      color: var(--secondary-text-color);
      font-size: 0.85em;
    }
    ha-chart-base { margin-top: var(--hea-space-m); }
  `;getCardSize(){return 9}async _fetch(){if(!this._hass||this._asked)return;this._asked=!0;let e=++this._request;await E(this._hass);try{let t=await this._hass.callWS({type:sn});if(e!==this._request)return;this._payback=t,this._state=t?.start?"ready":"empty"}catch(t){if(e!==this._request)return;this._state="error",console.error(`${this.localName}: could not work out payback`,t)}this._render()}_content(e){return this._state==="empty"?`<p class="message">${this._labels.payback_none}</p>`:super._content(e)}_caption(){return""}_isEmpty(){return!this._payback?.spent_line?.length}_body(e){if(!this._payback)return"";let t=this._money(e);return`
      ${this._figures(t)}
      <p class="outlook">${m(this._outlook(t))}</p>
      ${this._estimate()}
      ${this._noteList(this._unpricedNotes(t))}
      ${super._body(e)}`}_money(e){return{...e,currency:this._payback?.currency??e.currency}}_figures(e){let t=this._payback,s=this._labels,o=t.spent-t.recovered,a=[["saved",s.payback_saved,t.saved],...t.typed_day?[["typed",h(s.payback_typed,{day:F(he(t.typed_day),e)}),t.typed]]:[],...t.rebates_paid?[["rebates_paid",s.payback_rebates,t.rebates_paid]]:[]],n=t.plan_current?s.payback_against_current:h(s.payback_against,{plan:t.plan}),l=t.plan?`<div class="hint">${m(n)}</div>`:"";return`
      <div class="figures">
        ${this._line("line","spent",s.payback_spent,t.spent,e)}
        ${this._line("line","recovered",s.payback_recovered,t.recovered,e)}
        ${a.map(([i,c,d])=>this._line("line part",i,c,d,e)).join("")}
        ${this._line(`line remaining${o<0?" gain":""}`,"remaining",o<0?s.payback_beyond:s.payback_to_recover,Math.abs(o),e)}
      </div>
      ${l}`}_line(e,t,s,o,a){return`
      <div class="${e}">
        <span class="label">${m(s)}</span>
        <span class="value" data-figure="${t}">${u(o,a)}</span>
      </div>`}_outlook(e){let{outlook:t,payback_day:s,projection_from:o}=this._payback,a=this._labels[on[t]]??"",n=s??o;return h(a,{day:n?F(he(n),e):""})}_estimate(){return this._payback.outlook!=="projected"?"":`<div class="hint">${m(this._labels.payback_estimate)}</div>`}_unpricedNotes(e){let t=new Map;for(let s of this._payback.unpriced??[]){let o=t.get(s.why);t.set(s.why,{first:o?.first??s.first_day,last:s.last_day})}return[...t.entries()].map(([s,{first:o,last:a}])=>h(this._labels[an[s]]??this._labels.payback_not_priced,{period:N({start:he(o),end:he(a)},e)}))}_noteList(e){return e.length?'<ul class="notes">'+e.map(s=>"<li>"+m(s)+"</li>").join("")+"</ul>":""}_chartMarkup(){return'<ha-chart-base chart-type="line"></ha-chart-base>'}_series(){let e=this._payback,t=new Date;t.setHours(0,0,0,0);let s=he(e.start).getTime(),o=l=>l.map(([i,c])=>[he(i).getTime(),c]),a=o(e.recovered_line),n=a.length&&a[0][0]<=s?[]:[[s,0]];return[this._lineSeries(Ge.spent,o(e.spent_line),t),this._lineSeries(Ge.recovered,[...n,...a],t)]}_lineSeries(e,t,s){let o=t.at(-1),a=Math.max(s.getTime(),o[0]);return{id:e.id,name:this._labels[e.name],type:"line",step:"end",symbol:"none",lineStyle:{width:2},itemStyle:{color:this._colour(e)},data:[...t,[a,o[1]]]}}_options(e){let t=this._money(e);return{xAxis:{type:"time"},grid:{top:15,bottom:0,left:1,right:1,containLabel:!0},yAxis:{type:"value",name:j(t),nameGap:2,nameTextStyle:{align:"left"},splitNumber:5,splitLine:{show:!0},axisLabel:{formatter:s=>P(s,t),hideOverlap:!0}},tooltip:{trigger:"axis",formatter:s=>this._tooltipFor(s,t)},legend:{show:!0,type:"custom",data:[Ge.spent,Ge.recovered].map(s=>({id:s.id,name:this._labels[s.name],itemStyle:{color:this._colour(s)}}))}}}_tooltipFor(e,t){let s=Array.isArray(e)?e:[e];if(!s.length)return;let o=document.createElement("div");o.append(ne(F(new Date(s[0].value[0]),t)));for(let a of s)o.append(Ce(a.color,a.seriesName,u(a.value[1],t)));return o}},nn=()=>{g(rn,xt,{name:"Home Energy Advisor: Payback",description:"What your installation cost, against what it has recovered, and when it pays for itself."})};nn();var ws="hea-plans-card",xs=`${ws}-editor`,ln="home_energy_advisor/compare_plans",cn=[{key:"energy",label:"plans_energy",group:"pay"},{key:"daily",label:"plans_daily",figure:"daily_charges",group:"pay"},{key:"demand",label:"plans_demand",figure:"demand_charges",group:"pay"},{key:"export",label:"plans_export",figure:"export_credit",group:"earn"}],dn=[{key:"pay",label:"plans_you_pay"},{key:"earn",label:"plans_you_earn"}],hn=r=>"demand_charges"in r||!!r.demand_charge_missing,q=r=>!!(r.incomplete||r.no_price),un=r=>!r.follows_prices&&!!(r.rates?.import_market||r.rates?.export_market),gs="grid",pn=(r,e)=>q(r)||q(e)?(q(r)?1:0)-(q(e)?1:0):r.total-e.total,Et=class extends ${static titleKey="title_plans";static narrowQuery=L;static cardStyle=`${ye}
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
  `;static getConfigElement(){return document.createElement(xs)}getCardSize(){return 5}async _fetch(){if(!this._hass||!this._period)return;let e=++this._request;await E(this._hass);try{let t=await this._hass.callWS({type:ln,start_time:this._period.start.toISOString(),end_time:this._period.end.toISOString()});if(e!==this._request)return;this._compared=t,this._state=t?.plans?.length?"ready":"empty"}catch(t){if(e!==this._request)return;this._state="error",console.error(`${this.localName}: could not compare the plans`,t)}this._render()}_content(e){return this._state==="empty"?`<p class="message">${this._labels.no_plans}</p>`:super._content(e)}_body(e){if(!this._compared?.plans)return"";let t=[...this._compared.plans].sort(pn),s=t.filter(f=>!q(f)),o=s.find(f=>f.current),a=o?.daily_charge_missing?void 0:o,n=s.length>1?s[0]:void 0,l=!this._isNarrow();this._gridOnly=oe(this._hass);let i=t.some(hn),c=l?cn.filter(f=>(!this._gridOnly||f.group!=="earn")&&(i||f.key!=="demand")):[],d=l&&t.some(f=>"without_installation"in f),p=[this._compared.hours===0?this._labels.plans_no_readings:"",this._currentNote(o),o?.history_from?.length?h(this._labels.plans_current_history_from,{plans:I(new Intl.ListFormat(e.language,{type:"conjunction"}).format(o.history_from))}):"",this._labels.plans_note,this._archivedNote(),s.some(f=>f.breakdown)?this._labels.plans_open:"",l?"":this._breakdownHidden(i),s.some(un)?this._resolution(e):"",d&&i?this._labels.plans_demand_note:"",this._installationHint(t)].filter(Boolean),_={current:a,cheapest:n,parts:c,without:d};return`
      ${this._flows(e)}
      ${this._installation(e)}
      ${this._leftOut(e)}
      <div class="scroll">
        <table class="plans">
          <thead>${this._head(_)}</thead>
          ${t.map(f=>this._plan(f,_,e)).join("")}
        </table>
      </div>
      ${p.map(ys).join("")}`}_head({parts:e,without:t}){let s=(i,c="")=>`<th${ue(c)}>${i}</th>`,o=[s(this._labels.plans_total,"rule"),...t?[s(this._labels.plans_without,"rule without")]:[],s(this._labels.plans_vs_current)],a=[s(this._labels.plans_plan),...e.map((i,c)=>s(this._labels[i.label],this._partClasses(e,c))),...o].join("");if(!e.length)return`<tr>${a}</tr>`;let n=dn.map(i=>{let c=e.filter(p=>p.group===i.key).length;return c?`<th class="${i.key==="earn"?"rule earn":"rule"}" colspan="${c}">${this._labels[i.label]}</th>`:""}).join(""),l=t?`<th class="rule"></th><th class="rule without">${this._labels.plans_without_group}</th><th></th>`:`<th colspan="${o.length}" class="rule"></th>`;return`<tr class="groups"><th></th>${n}${l}</tr>
      <tr>${a}</tr>`}_without(e,t){if(!("without_installation"in e))return'<td class="rule"></td>';let s=u(e.without_installation,t),o=k(e.without_installation,t)?"loss":"",a=e.without_installation-e.total,n=u(Math.abs(a),t),l=k(a,t),i=l==="loss"?h(this._labels.plans_costs_more,{amount:n}):h(this._labels.plans_saves,{amount:n}),c=["saves",l].filter(Boolean).join(" ");return`<td class="${["rule",o].filter(Boolean).join(" ")}" data-figure="without:${e.id}">${s}<div class="${c}">${i}</div></td>`}_partClasses(e,t){let s=e[t];return[t===0||e[t-1].group!==s.group?"rule":"",s.group==="earn"?"earn":""].filter(Boolean).join(" ")}_currentNote(e){return e?e.daily_charge_missing?this._labels.plans_current_daily_missing:"":this._labels.plans_no_current}_breakdownHidden(e){let t=this._gridOnly?"plans_breakdown_hidden_import":"plans_breakdown_hidden";return this._labels[e?`${t}_demand`:t]}_flows(e){if(!this._compared.hours)return"";let t=this._gridOnly?"plans_flows_import":"plans_flows",s=this._compared.left_out?.length?`${t}_compared`:t,o=this._labels[s];return`<div class="flows">${h(o,{imported:b(this._compared.imported_kwh,e),exported:b(this._compared.exported_kwh,e)})}</div>`}_installation(e){let t=this._compared.installation;if(!t||!("saved"in t))return"";let s=i=>Math.round(i*100),o=(s(t.without_installation)-s(t.paid))/100,n=k(o,e)==="loss"?"plans_installation_cost_more":"plans_installation_saved";return`<div class="installation">${h(this._labels[t.current?`${n}_current`:n],{saved:u(Math.abs(o),e),plan:I(t.plan),without:u(t.without_installation,e),paid:u(t.paid,e)})}</div>`}_installationHint(e){return e.some(s=>"without_installation"in s)&&!this._compared.installation?this._labels.plans_installation_hint:""}_leftOut(e){let t=this._compared.left_out??[];if(!t.length||!this._compared.hours)return"";let s=new Map;for(let a of t){let n=a.kwh!==void 0,l=`${n?"impossible":"missing"}:${a.source}`,i=s.get(l)??{source:a.source,impossible:n,whens:[]};i.whens.push(this._stretch(a,e)),s.set(l,i)}let o=new Map;for(let{source:a,impossible:n,whens:l}of s.values()){let i=l.join(", "),c=n?`impossible:${a}`:`missing:${i}`,d=o.get(c)??{when:i,impossible:n,sources:[]};d.sources.push(a),o.set(c,d)}return[...o.values()].map(a=>`<div class="flows left-out" data-source="${I(a.sources.join(" "))}">${this._leftOutWording(a,e)}</div>`).join("")}_leftOutWording({when:e,impossible:t,sources:s},o){if(t)return h(this._labels.plans_left_out_impossible,{when:e,sensor:this._sensor(s[0])});if(s.length>1){let a=s.map(i=>i===gs?this._labels.plans_your_grid_meters:this._sensor(i)),n=this._labels.plans_left_out_many,l=new Intl.ListFormat(o,{type:"conjunction"}).format(a);return/(^|[.!?]\s+)\{sources\}/.test(n)&&(l=l.charAt(0).toLocaleUpperCase(o)+l.slice(1)),h(n,{when:e,sources:l})}return s[0]===gs?h(this._labels.plans_left_out_meters,{when:e}):h(this._labels.plans_left_out_price,{when:e,sensor:this._sensor(s[0])})}_stretch(e,t){let s=new Date(e.from),o=new Date(e.to),a=F(s,t)===F(o,t),n={from:$e(s,t),to:a?_e(o,t):$e(o,t)};return e.kwh===void 0?h(this._labels.plans_stretch,n):h(this._labels.plans_stretch_kwh,{...n,kwh:b(e.kwh,t)})}_sensor(e){let t=this._hass?.states?.[e]?.attributes?.friendly_name,s=I(e);return t&&t!==e?`${I(t)} (${s})`:s}_plan(e,{current:t,cheapest:s,parts:o,without:a},n){let l=this._opened.has(e.id),i=this._name(e,s,l,n),c=1+o.length+2+(a?1:0);if(q(e)){let v=e.follows_prices?"plans_no_price_current":"plans_no_price",pe=e.no_price?h(this._labels[v],{sensors:(e.no_price_entities??[]).map(Ns=>this._sensor(Ns)).join(", ")}):this._labels.plans_incomplete;return`<tbody data-plan="${e.id}"><tr>${i}
        <td class="incomplete rule" colspan="${c-1}">${pe}</td></tr></tbody>`}let d=o.map((v,pe)=>this._part(e,v,n,this._partClasses(o,pe))).join(""),p=t&&e!==t?this._difference(e,t,n):"<td></td>",_=this._exportNotes(e,n).trim(),f=l&&e.breakdown?`<tr class="bill-row"><td colspan="${c}">${this._bill(e,n)}</td></tr>`:"";return`<tbody data-plan="${e.id}">
      <tr class="figures">${i}${d}${this._total(e,n)}${a?this._without(e,n):""}${p}</tr>
      ${_?`<tr class="note"><td colspan="${c}">${_}</td></tr>`:""}
      ${f}
    </tbody>`}_name(e,t,s,o){let a=this._beenOn(e,o),n=[e.current?["current",this._labels.plans_your_plan]:void 0,a?["been-on",a]:void 0,e===t?["cheapest",this._labels.plans_cheapest]:void 0].filter(Boolean).map(([i,c])=>`<span class="tag ${i}">${c}</span>`).join("");return`<th>${e.breakdown&&!q(e)?`<button class="open" type="button" aria-expanded="${s}">${I(e.name)}</button>`:I(e.name)}${gn(n)}</th>`}_beenOn(e,t){let s=e.been_on??[];if(!s.length)return"";let o=mn(t),a=c=>I(_n(c,t)),n=s.find(c=>(!c.from||c.from<=o)&&(!c.until||c.until>=o));if(n)return n.from?h(this._labels.plans_since,{date:a(n.from)}):this._labels.plans_on_now;let l=s.filter(c=>c.from&&c.from>o).map(c=>c.from).sort()[0];if(l)return h(this._labels.plans_from,{date:a(l)});let i=s.map(c=>c.until).filter(Boolean).sort().at(-1);return i?h(this._labels.plans_until,{date:a(i)}):""}_archivedNote(){let e=this._compared.archived??0;if(!e)return"";let t=e===1?this._labels.plans_archived_one:this._labels.plans_archived_many;return h(t,{count:String(e)})}get _opened(){return this._openPlans??=new Set,this._openPlans}_afterRender(){this._listening||(this._listening=!0,this.shadowRoot.addEventListener("click",e=>{let s=e.target.closest?.("tr.figures")?.closest("tbody[data-plan]")?.dataset.plan;s&&(this._opened.has(s)?this._opened.delete(s):this._opened.add(s),this._render())}))}_bill(e,t){let{daily:s,demand:o}=e.breakdown,a=new Intl.NumberFormat(t.language,{maximumFractionDigits:2}),n=(d,p,_)=>Y(t,{name:p,rate:h(this._labels.plans_per_day,{amount:u(d.rate,t)}),used:h(d.days===1?this._labels.plans_day:this._labels.plans_days,{days:a.format(d.days)}),amount:d.amount,side:bs(d.amount),key:_}),l=[n(s,this._labels.plans_daily,"daily"),...o?[n(o,this._labels.plans_demand,"demand")]:[],...this._importLines(e,t),...this._gridOnly?[]:this._exportLines(e,t),Y(t,{name:this._labels.plans_total,money:vs("bill-total",e.total,this._labels,t),classes:"total"})],i=["",this._labels.plans_rate,this._labels.plans_used,this._labels.plans_amount].map(d=>`<th>${d}</th>`).join(""),c=e.breakdown.average_import_rate===null?"":ys(this._labels.plans_average_note);return`<table class="bill"><thead><tr>${i}</tr></thead><tbody>${l.join("")}</tbody></table>${c}`}_rate(e,t){return`${te(e,t)} ${ee(t)}`}_averageOf({kwh:e,amount:t},s){return e?h(this._labels.plans_average,{rate:this._rate(t/e,s)}):""}_importLines(e,t){let{imports:s}=e.breakdown,o=this._averageVerdict(e,t),a=this._labels[e.follows_prices?"plans_your_prices":"plans_market_price"],n=s.map((i,c)=>Y(t,{name:i.rate===null?a:i.name||this._labels.plans_unnamed_price,rate:i.rate===null?this._averageOf(i,t):this._rate(i.rate,t),used:b(i.kwh,t),amount:i.amount,side:"loss",key:"import-"+c})),l=o?.colour?"box-shadow: inset 4px 0 0 "+o.colour.edge:"";return n.push(Y(t,{name:this._labels.plans_energy,rate:this._average(e,t,"bill-average",o),used:b(kt(s,"kwh"),t),amount:e.energy,side:"loss",key:"energy",classes:"subtotal",style:l})),n}_exportLines(e,t){let{exports:s}=e.breakdown,o=s.map((n,l)=>Y(t,{name:this._exportName(n,e),rate:n.rate===null?this._averageOf(n,t):this._rate(n.rate,t),used:b(n.kwh,t),amount:-n.amount,side:"gain",key:"export-"+l}));s.length>1&&o.push(Y(t,{name:this._labels.plans_export,used:b(kt(s,"kwh"),t),amount:-kt(s,"amount"),side:"gain",key:"export",classes:"subtotal"}));let a=(e.export_unpaid??0)+(e.export_carried??0);return a>0&&o.push(Y(t,{name:this._labels.plans_capped,amount:a,side:"loss",key:"capped"})),o}_exportName(e,t){return e.rate===null?this._labels[t.follows_prices?"plans_your_export_price":"plans_market_price"]:e.name?e.name:e.beyond_allowance?this._labels.plans_export_beyond:this._labels.plans_export_rate}_average(e,t,s,o=this._averageVerdict(e,t)){if(!o)return"";let a=o.colour?` style="color: ${o.colour.text}"`:"";return`<span class="average" data-figure="${s}"${a} title="${I(o.title)}">${o.text}</span>`}_averageVerdict(e,t){let s=e.breakdown,o=s?.average_import_rate;if(o==null)return;let a=p=>this._rate(p,t),n=s.cheapest_import_rate,l=s.dearest_import_rate,i=l-n,c=i>0?nt((l-o)/i,{dark:ae(this)}):void 0,d=e.rates?.import_market?this._labels.plans_average_title_market:this._labels.plans_average_title;return{colour:c,text:h(this._labels.plans_average,{rate:a(o).replace(" ","\xA0")}),title:h(d,{average:a(o),cheapest:a(n),dearest:a(l)})}}_exportNotes(e,t){return[["unpaid",e.export_unpaid,this._labels.plans_export_unpaid],["carried",e.export_carried,this._labels.plans_export_carried]].filter(([,s])=>s>0).map(([s,o,a])=>`<div class="difference" data-figure="export-${s}:${e.id}">${h(a,{amount:u(o,t)})}</div>`).join("")}_resolution(e){let t=this._compared.five_minute_from;if(!t)return this._labels.plans_market_hourly;let s=new Date(t);return s<=this._period.start?this._labels.plans_market_five_minutes:h(this._labels.plans_market_from,{date:$e(s,e)})}_total(e,t){return vs(`total:${e.id}`,e.total,this._labels,t,"total rule")}_part(e,{key:t,figure:s=t,group:o},a,n=""){if(t==="daily"&&e.daily_charge_missing)return`<td${ue(n)} data-figure="${t}:${e.id}">${this._labels.plans_daily_missing}</td>`;if(t==="demand"&&!(s in e)){let _=e.demand_charge_missing?this._labels.plans_demand_missing:"";return`<td${ue(n)} data-figure="${t}:${e.id}">${_}</td>`}let l=o==="earn"?"gain":bs(e[s]);if(t!=="energy"||!e.breakdown)return St(`${t}:${e.id}`,e[s],a,{classes:n,side:l});let i=k(e[s],a)?l:"",c=[n,i].filter(Boolean).join(" "),d=this._average(e,a,"average:"+e.id),p=d?"<div>"+d+"</div>":"";return`<td${ue(c)} data-figure="${t}:${e.id}">${u(e[s],a)}${p}</td>`}_difference(e,t,s){let o=t.total-e.total,a=k(o,s);if(!a)return`<td class="difference" data-figure="difference:${e.id}">${this._labels.plans_same_short}</td>`;let n=this._labels[a==="gain"?"plans_cheaper":"plans_dearer"],l=h(n,{amount:u(Math.abs(o),s)});return`<td class="difference ${a}" data-figure="difference:${e.id}">${l}</td>`}},ys=r=>`<div class="hint">${r}</div>`,bs=r=>r<0?"gain":"loss",mn=r=>new Intl.DateTimeFormat("en-CA",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:r.timeZone}).format(new Date),_n=(r,e)=>new Intl.DateTimeFormat(e.language,{day:"numeric",month:"short",timeZone:"UTC"}).format(new Date(`${r}T12:00:00Z`)),kt=(r,e)=>r.reduce((t,s)=>t+s[e],0),fn=r=>r?` style="${r}"`:"",Y=(r,{name:e,rate:t="",used:s="",amount:o,side:a,money:n,key:l,classes:i="",style:c=""})=>{let d=n??St("bill-"+l,o,r,{side:a});return`<tr${ue(i)}><th${fn(c)}>${I(e)}</th><td>${t}</td><td>${s}</td>${d}</tr>`},ue=r=>r?` class="${r}"`:"",St=(r,e,t,{classes:s="",side:o=""}={})=>{let a=k(e,t)?e:0,n=[s,a?o:""].filter(Boolean).join(" ");return`<td${ue(n)} data-figure="${r}">${u(a,t)}</td>`},vs=(r,e,t,s,o="")=>{if(k(-e,s)!=="gain")return St(r,e,s,{classes:o,side:"loss"});let a=h(t.plans_in_credit,{amount:u(-e,s)});return`<td class="${[o,"gain"].filter(Boolean).join(" ")}" data-figure="${r}">${a}</td>`},gn=r=>r?`<span class="tags">${r}</span>`:"",I=r=>String(r).replaceAll(/[&<>"']/g,e=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[e]),$t=class extends y{},yn=()=>{w(xs,$t),g(ws,Et,{name:"Home Energy Advisor: Compare tariff plans",description:"What each tariff plan you have entered would have cost over the selected period, for the whole home."})};yn();var bn="hea-bills-card",vn="home_energy_advisor/check_bills",wn="-",At=r=>new Date(`${r}T00:00`),ks=(r,e)=>N({start:At(r.first_day),end:At(r.last_day)},e),Es=({figure:r,period:e})=>e==null?r:`${r}:${e}`,xn={energy:"bills_energy",price:"bills_price",daily:"bills_daily",total:"bills_total",export_energy:"bills_export_energy",export_price:"bills_export_price",export_credit:"bills_export_credit"},kn=(r,{language:e,currency:t})=>new Intl.NumberFormat(e,{...t?{style:"currency",currency:t}:{},minimumFractionDigits:2,maximumFractionDigits:4}).format(r),En=(r,{language:e})=>new Intl.NumberFormat(e,{style:"percent",signDisplay:"exceptZero",minimumFractionDigits:1,maximumFractionDigits:1}).format(r),$n={no_current_plan:"bills_no_current_plan",no_price:"bills_no_price",no_daily_charge:"bills_no_daily_charge"},Tt=class extends ${static titleKey="title_bills";static cardStyle=`${ye}
    /* Beyond the tolerance: the warning colour, never the loss colour, because
       a figure HEA charged high is no more bad news than one it charged low. */
    td.out { color: var(--warning-color, #ffa600); }
    .mark { margin-left: 2px; font-weight: 600; }
    .notes {
      margin: var(--hea-space-m) 0 0;
      padding-left: var(--hea-space-l);
      color: var(--secondary-text-color);
      font-size: 0.85em;
    }
    .tolerance {
      margin: var(--hea-space-m) 0 0;
      color: var(--secondary-text-color);
      font-size: 0.8em;
    }
  `;getCardSize(){return 5}async _fetch(){if(!this._hass||this._asked)return;this._asked=!0;let e=++this._request;await E(this._hass);try{let t=await this._hass.callWS({type:vn});if(e!==this._request)return;this._checked=t,this._state=t?.bills?.length?"ready":"empty"}catch(t){if(e!==this._request)return;this._state="error",console.error(`${this.localName}: could not check the bills`,t)}this._render()}_content(e){return this._state==="empty"?`<p class="message">${this._labels.bills_none}</p>`:super._content(e)}_caption(){return""}_body(e){let t=this._checked?.bills??[];if(!t.length)return"";let s={...e,currency:this._checked.currency??e.currency},o=this._rows(t),a=t.flatMap(n=>this._notes(n,s));return`
      <div class="scroll">
        <table>
          <thead><tr><th></th>${t.map(n=>`<th>${m(ks(n,e))}</th>`).join("")}</tr></thead>
          <tbody>${o.map(({key:n,name:l})=>`<tr><th scope="row">${m(l)}</th>${t.map(i=>this._cell(i,n,s)).join("")}</tr>`).join("")}</tbody>
        </table>
      </div>
      ${this._noteList(a)}
      <p class="tolerance">${this._labels.bills_tolerance}</p>`}_noteList(e){return e.length?'<ul class="notes">'+e.map(s=>"<li>"+s+"</li>").join("")+"</ul>":""}_rows(e){let t=new Map;for(let s of e)for(let o of s.figures){let a=Es(o);t.has(a)||t.set(a,{key:a,name:this._name(o)})}return[...t.values()]}_name({figure:e,period:t}){let s=this._labels;if(t==null)return s[xn[e]]??e;let o=e==="price"?s.bills_period_price:s.bills_period_energy;return h(o,{period:t})}_cell(e,t,s){let o=e.figures.find(p=>Es(p)===t),a=`data-figure="${m(t)}" data-bill="${m(e.id)}"`;if(o?.difference==null)return`<td ${a}>${wn}</td>`;let n=En(o.difference,s),l=h(this._labels.bills_both,{bill:this._value(o,o.bill,s),charged:this._value(o,o.charged,s)}),i=o.verdict!=="agrees",c=o.verdict==="hea_low"?this._labels.bills_low:this._labels.bills_high,d=n+": "+l+(i?". "+c:"");return`<td ${a}${i?' class="out"':""}><span class="reveal" tabindex="0" aria-label="${m(d)}"><span class="apart">${m(n)}</span>`+(i?'<span class="mark" aria-hidden="true">!</span>':"")+`<span class="revealed" aria-hidden="true">${m(l)}</span></span></td>`}_value({figure:e},t,s){switch(e){case"energy":case"export_energy":return b(t,s);case"price":case"export_price":return`${te(t,s)} ${ee(s)}`;case"daily":return h(this._labels.bills_per_day,{amount:kn(t,s)});default:return u(t,s)}}_notes(e,t){let s=this._labels,o=m(ks(e,t)),a=[];e.unchecked&&a.push(h(s[$n[e.unchecked]]??s.bills_no_current_plan,{bill:o,entities:m(e.no_price_entities.join(", "))}));for(let n of e.price_changes)a.push(h(s.bills_price_changed,{bill:o,period:m(n.period??s.bills_energy),day:m(F(At(n.day),t))}));return e.left_out.length&&a.push(h(s.bills_left_out,{bill:o})),a}},Sn=()=>{g(bn,Tt,{name:"Home Energy Advisor: Bills",description:"Each bill you entered, checked against what was charged for its dates."})};Sn();var As="hea-self-sufficiency-card",Ts=`${As}-editor`,$s=["energyUsed","energyFromGrid","energyFromGeneration","energyFromBattery","energyFromBatterySolar"],An={maximumFractionDigits:0},Ss=.005,Ot=class extends T{static titleKey="title_self_sufficiency";static chartTag="ha-gauge";static bearingCard={type:"energy-self-sufficiency-gauge"};static emptyKey="no_energy_in_period";static cardStyle=`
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
  `;static getConfigElement(){return document.createElement(Ts)}getCardSize(){return 4}_isEmpty(){return this._totals().energyUsed<=0}_totals(){return(this._result?.devices??[]).reduce((e,t)=>{for(let s of $s)e[s]+=t[s];return e},Object.fromEntries($s.map(e=>[e,0])))}_shares(){let e=this._totals(),t=e.energyUsed,s=i=>e[i]/t,o=s("energyFromBatterySolar"),a=s("energyFromGeneration")+o,n=s("energyFromBattery")-o,l=s("energyFromGrid");return{generation:a,storedSolar:o,battery:n,grid:l,unaccounted:Math.max(0,1-a-n-l)}}_body(e){let t=super._body(e);return!this._chartReady||this._isEmpty()?t:`${t}${this._breakdown(e)}`}_gauges(){let e=this._shares(),t=this._totals().energyFromBattery>0;return[{key:"generation",label:this._labels.from_generation,note:e.storedSolar>Ss?this._labels.including_stored_solar:"",colour:"var(--energy-solar-color, #ff9800)"},t&&{key:"storedSolar",label:this._labels.of_which_stored_solar,colour:"var(--energy-solar-color, #ff9800)"},t&&{key:"battery",label:this._labels.from_battery_grid,colour:"var(--energy-battery-out-color, #4db6ac)"},{key:"grid",label:this._labels.from_grid,colour:"var(--energy-grid-consumption-color, #488fc2)"}].filter(Boolean).map(s=>({...s,value:e[s.key]}))}_chartMarkup(){let e=Z(this._hass),t=h(this._labels.energy_used_came_from,{energy:b(this._totals().energyUsed,e)}),s=this._gauges().map(({key:o,label:a,note:n,colour:l})=>`
        <div class="gauge">
          <ha-gauge data-gauge="${o}" style="--gauge-color: ${l}"></ha-gauge>
          <div class="headline">${a}</div>
          ${n?`<div class="headline">${n}</div>`:""}
        </div>`).join("");return`<div class="intro" data-figure="energy-used">${t}</div>
      <div class="gauges">${s}</div>`}_breakdown(e){let{unaccounted:t}=this._shares();return`${t>Ss?`<div class="share">${this._labels.unaccounted}
            <span class="value" data-share="unaccounted">${re(t,e)}</span></div>`:""}<div class="note">${this._labels.self_sufficiency_note}</div>`}_afterRender(){if(!this._chartReady||this._isEmpty())return;let e=Object.fromEntries(this._gauges().map(({key:t,value:s})=>[t,s]));for(let t of this.shadowRoot.querySelectorAll("ha-gauge"))t.hass=this._hass,t.min=0,t.max=100,t.value=e[t.dataset.gauge]*100,t.label="%",t.formatOptions=An,t.locale=this._hass?.locale}},Ct=class extends y{},Tn=()=>{w(Ts,Ct),g(As,Ot,{name:"Home Energy Advisor: Self-sufficiency",description:"What share of the selected period's energy came from the household's own generation."})};Tn();var Os="hea-sources-card",Cs=`${Os}-editor`,On=({energyFromGrid:r,energyUsed:e})=>e>0&&r>=0&&r<=e?r/e:void 0,Cn=[{field:"name",label:"device"},{field:"energyUsed",label:"energy",format:b},{field:"energyFromGrid",label:"grid",format:b},{field:"energyFromGeneration",label:"generation",format:b},{field:"energyFromBattery",label:"battery",format:b},{derive:On,label:"from_grid",format:re}],Fs={energy_used:{field:"energyUsed",label:"energy_used"},energy_from_grid:{field:"energyFromGrid",label:"from_grid"},energy_from_generation:{field:"energyFromGeneration",label:"from_generation"},energy_from_battery:{field:"energyFromBattery",label:"from_battery"}},Ft=class extends U{static titleKey="title_sources";static columns=Cn;static sorts=Fs;static defaultSort="energy_used";static getConfigElement(){return document.createElement(Cs)}},Rt=class extends y{_extraSchema(){return Me(Fs,S(this._hass))}},Fn=()=>{w(Cs,Rt),g(Os,Ft,{name:"Home Energy Advisor: Energy sources",description:"Grid, generation and battery behind each device's energy over the period."})};Fn();var Ds="hea-totals-card",Is=`${Ds}-editor`,Rs=[{key:"actualCost",label:"paid"},{key:"costAtGridPrice",label:"would_have_paid"},{key:"costSavings",label:"saved"}],Dt=class extends ${static titleKey="title_totals";static cardStyle=`${Te}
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
  `;static getConfigElement(){return document.createElement(Is)}getCardSize(){return 3}_body(e){let t=this._result?.totals;return`<div class="figures">${(this._result?.gridOnly?Rs.slice(0,1):Rs).map(({key:a,label:n})=>{let l=t?.[a],i=a==="costSavings"?k(l,e):"",c=i?` ${i}`:"";return`
        <div class="figure">
          <span class="label">${Oe(n)}${this._labels[n]}</span>
          <span class="value${c}" data-figure="${a}">${u(l,e)}</span>
          ${this._comparedTo(a,l,e)}
        </div>`}).join("")}</div>`}_comparedTo(e,t,s){let o=this._result?.totals?.before?.[e];if(!Number.isFinite(o)||!Number.isFinite(t))return"";let a=Q(e,t-o,s);return`<span class="${a?`compare ${a}`:"compare"}" data-compare="${e}">${h(this._labels.compared,{change:X(t-o,s),before:u(o,s)})}</span>`}},It=class extends y{},Rn=()=>{w(Is,It),g(Ds,Dt,{name:"Home Energy Advisor: Totals",description:"What the selected period cost, what it would have cost at grid price, and the difference."})};Rn();
