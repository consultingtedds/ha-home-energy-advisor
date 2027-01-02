var zs=[4,4,0,0],Ks=[0,0,4,4],Ht=r=>r!==null&&typeof r=="object"&&!Array.isArray(r),Ys=r=>{let e=Ht(r)?r.value:r;return Array.isArray(e)?e[1]:e},je=(r,e)=>{let t=Ht(r)?{...r}:{value:r};return{...t,itemStyle:{...t.itemStyle,...e}}},ke=r=>{let e=Math.max(...r.map(({data:s})=>s.length),0),t=r.map(({data:s})=>[...s]);for(let s of qs(r))for(let o=0;o<e;o++)Vs(t,o,s);return r.map((s,o)=>({...s,data:t[o]}))},qs=r=>{let e=new Map;return r.forEach((t,s)=>{let o=t.stack??Symbol(s),a=e.get(o);a?a.push(s):e.set(o,[s])}),[...e.values()]},Vs=(r,e,t)=>{let s=!1,o=!1;for(let a=t.length-1;a>=0;a--){let n=t[a],l=r[n][e];if(l===void 0)continue;let i=Ys(l);i?i>0&&!s?(r[n][e]=je(l,{borderRadius:zs}),s=!0):i<0&&!o&&(r[n][e]=je(l,{borderRadius:Ks}),o=!0):r[n][e]=je(l,{borderWidth:0})}};var Pt="_energy",Be="energy_";var Zs=(r,e)=>{let t=r||(e?`${Be}${e}`:"");return t?t.startsWith(Be)?`_${t}`:`_${Be}${t}`:Pt},Xs=(r,e)=>typeof r=="string"&&r.startsWith(Pt)&&e!==null&&typeof e=="object"&&typeof e.subscribe=="function"&&"start"in e,Qs=(r=new Date)=>{let e=new Date(r);return e.setDate(e.getDate()-30),e.setHours(0,0,0,0),{start:e,end:r,fallback:!0}},Js=r=>{let e=r?.connection;if(!e)return{};let t={};for(let s of Object.keys(e)){let o;try{o=e[s]}catch{continue}Xs(s,o)&&(t[s]=o)}return t},eo=(r,e)=>{let t=Js(r),s=Zs(e,r?.panelUrl);if(t[s])return t[s];let[o]=Object.values(t);return o??null},to=r=>r?.startCompare&&r?.endCompare?{compare:{start:r.startCompare,end:r.endCompare,mode:r.compareMode}}:{},Gt=(r,e,t)=>{let s=null,o=null,a=0,n=r,l=c=>{if(s)return!0;let d=eo(c,e);if(!d)return!1;let m=_=>t({start:d.start,end:d.end,fallback:!1,...to(_)});return s=d.subscribe(m),m(),!0},i=()=>{o=setTimeout(()=>{o=null,a+=1,!l(n)&&a<40&&i()},250)};return t(Qs()),l(r)||i(),{retry:c=>(c&&(n=c),l(n)),unsubscribe:()=>{o&&clearTimeout(o),o=null;try{typeof s=="function"&&s()}catch{}s=null}}};var Ee="sensor.home_energy_advisor_devices",ro="home_energy_advisor",$e=r=>{if(r?.states?.[Ee])return Ee;let e=r?.entities;if(!e)return Ee;for(let[t,s]of Object.entries(e))if(s?.platform===ro&&Array.isArray(r?.states?.[t]?.attributes?.devices))return t;return Ee},x=(r,e=void 0)=>{let t=r?.states?.[e??$e(r)]?.attributes?.devices;return Array.isArray(t)?t.filter(s=>s?.key).map(Wt):[]},J=(r,e=void 0)=>{let t=r?.states?.[e??$e(r)]?.attributes?.whole_home;return t?.key?Wt(t):null},jt=(r,e=void 0)=>{let t=r?.states?.[e??$e(r)]?.attributes?.settled_until;if(typeof t!="string")return null;let s=new Date(t);return Number.isNaN(s.getTime())?null:s},Bt=(r,e=void 0)=>{let t=r?.states?.[e??$e(r)]?.attributes?.labels;return t&&typeof t=="object"?t:{}},Wt=r=>({key:r.key,name:r.name||r.key,deviceId:r.device_id??null,untracked:!!r.untracked,statistics:r.statistics??{},areaId:r.area_id??null,areaName:r.area_name??null,floorId:r.floor_id??null,floorName:r.floor_name??null,upstream:r.upstream??null,gross:!!r.gross,labels:Array.isArray(r.labels)?r.labels:[]});var Ut=Object.freeze({kind:"all",id:null}),so={area:"areaId",floor:"floorId"},We=new Map,Ue=r=>(We.has(r)||We.set(r,{filter:Ut,listeners:new Set}),We.get(r)),fe=r=>Ue(r).filter,Se=(r,e)=>{let{listeners:t}=Ue(r);return t.add(e),()=>t.delete(e)},zt=(r,e)=>{let t=Ue(r),s={kind:e?.kind??"all",id:e?.id??null};if(!(s.kind===t.filter.kind&&s.id===t.filter.id)){t.filter=s;for(let o of t.listeners)try{o(s)}catch(a){console.warn("home-energy-advisor: a card could not follow the filter",a)}}},Kt=(r,e)=>{let{kind:t,id:s}=e??Ut;if(t==="all")return!0;if(t==="device")return r.key===s;if(r.untracked)return!1;if(t==="label")return(r.labels??[]).includes(s);let o=so[t];return o?(r[o]??null)===s:!0};var Yt={day:"numeric",month:"short",year:"numeric"},ee=r=>({language:r?.locale?.language||void 0,currency:r?.config?.currency||void 0,timeFormat:r?.locale?.time_format||void 0,timeZone:r?.locale?.time_zone==="server"?r?.config?.time_zone:void 0}),oo=({timeFormat:r,language:e})=>{if(r==="language"||r==="system"||!r){let t=r==="system"?void 0:e;return new Date("January 1, 2023 22:00:00").toLocaleString(t).includes("10")}return r==="12"},ge=(r,e)=>new Intl.DateTimeFormat(e.language,{hour:"numeric",minute:"2-digit",hourCycle:oo(e)?"h12":"h23",timeZone:e.timeZone}).format(r),D=(r,e)=>new Intl.DateTimeFormat(e.language,{...Yt,timeZone:e.timeZone}).format(r),ze=(r,{language:e},t="long")=>new Intl.DateTimeFormat(e,{month:t,year:"numeric"}).format(r),qt=(r,{language:e})=>new Intl.NumberFormat(e,{style:"unit",unit:"year",unitDisplay:"long",minimumFractionDigits:1,maximumFractionDigits:1}).format(r),Ae=(r,e)=>`${D(r,e)}, ${ge(r,e)}`,ao=(r,e)=>new Intl.DateTimeFormat(e.language,{weekday:"short",month:"short",day:"numeric",timeZone:e.timeZone}).format(r),no={hour:3600*1e3},Vt=(r,e,t)=>{let s=no[e];if(!s)return ao(r,t);let o=new Date(r.getTime()+s);return`${ge(r,t)} \u2013 ${ge(o,t)}`},u=(r,{language:e,currency:t})=>typeof r!="number"||!Number.isFinite(r)?"-":new Intl.NumberFormat(e,{...Zt(t),signDisplay:"negative"}).format(r),Zt=r=>r?Ke(r):{minimumFractionDigits:2,maximumFractionDigits:2},Ke=r=>({style:"currency",currency:r,currencyDisplay:"narrowSymbol"}),Xt=(r,{language:e,currency:t}={})=>{let o=10**new Intl.NumberFormat(e,Zt(t)).resolvedOptions().maximumFractionDigits;return Math.round(r*o)/o},te=(r,{language:e,currency:t})=>{if(typeof r!="number"||!Number.isFinite(r))return"-";let s=t?{...Ke(t),signDisplay:"exceptZero"}:{minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:"exceptZero"};return new Intl.NumberFormat(e,s).format(r)},io=new Set(["actualCost","costAtGridPrice","energyUsed"]),lo=new Set(["costSavings"]),k=(r,e)=>{if(typeof r!="number"||!Number.isFinite(r))return"";let t=Xt(r,e);return t===0?"":t>0?"gain":"loss"},co=new Set(["actualCost","costAtGridPrice","costSavings"]),re=(r,e,t)=>{if(typeof e!="number"||!Number.isFinite(e))return"";let s=co.has(r)?Xt(e,t):e;return s===0?"":io.has(r)?s<0?"gain":"loss":lo.has(r)?s>0?"gain":"loss":""},se=(r,e)=>{if(!Array.isArray(r))return"-";let[t,s]=r;if(![t,s].every(n=>Number.isFinite(n)))return"-";if(t===s)return u(t,e);let[o,a]=t<=s?[t,s]:[s,t];return`${u(o,e)} - ${u(a,e)}`},b=(r,{language:e})=>typeof r!="number"||!Number.isFinite(r)?"-":`${new Intl.NumberFormat(e,{maximumFractionDigits:1}).format(r)} kWh`,Qt={EUR:{symbol:"c",per:100},USD:{symbol:"\xA2",per:100},GBP:{symbol:"p",per:100}},U=(r,{language:e})=>typeof r!="number"||!Number.isFinite(r)?"-":new Intl.NumberFormat(e,{minimumFractionDigits:r===0?0:2,maximumFractionDigits:2}).format(r),z=({language:r,currency:e})=>e?Jt(r,e):"",Jt=(r,e)=>new Intl.NumberFormat(r,Ke(e)).formatToParts(0).find(t=>t.type==="currency")?.value??"",oe=({language:r,currency:e})=>{if(!e)return"/kWh";let t=Qt[e];return`${t?t.symbol:Jt(r,e)}/kWh`},ae=(r,{language:e,currency:t})=>{if(typeof r!="number"||!Number.isFinite(r))return"-";let s=t?Qt[t]:void 0;return new Intl.NumberFormat(e,{minimumFractionDigits:s?1:0,maximumFractionDigits:s?2:3}).format(s?r*s.per:r)},P=(r,{language:e})=>typeof r!="number"||!Number.isFinite(r)?"-":new Intl.NumberFormat(e,{style:"percent",maximumFractionDigits:0}).format(r),p=r=>String(r).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;"),L=(r,{language:e})=>r?new Intl.DateTimeFormat(e,Yt).formatRange(r.start,r.end):"";var tr="common",rr="home_energy_advisor",er=`component.${rr}.${tr}.card_`,qe=Object.freeze({paid:"Paid",would_have_paid:"Would have paid",saved:"Saved",lost:"Lost",range_column:"Paid (min-max)",range_note:"Paid (min-max) is the widest range these readings allow, not a typical error: a meter that reports every 30-90 minutes leaves the exact moment of use unknown.",range_whole_home:"What you paid could honestly sit between {range} - the widest these readings allow, not a typical error.",range_device:"What you paid could be between {range}.",range_note_rollover:"Hover over or tap a figure in Paid to see the range it could honestly have been. That range is the widest these readings allow, not a typical error: a meter that reports every 30-90 minutes leaves the exact moment of use unknown.",forgone_column:"Could have earned",forgone_note:"Could have earned is what the generation each device used could have earned had you exported it instead, at your export rate at the time. It is money you did not receive, not money you paid, and it is not part of Paid.",forgone_hidden_note:"Could have earned, what the generation each device used could have earned had you exported it instead, is shown on a wider screen.",device_costs_note:"The solid part of each bar is what the device cost. The whole bar is what it would have cost had all its energy come from the grid, at your grid price at the time.",compared:"{change} vs {before}",compared_period:"{period} vs {compared}",saved_share:"{percent} of what you would have paid was saved.",lost_share:"{percent} more was paid than the grid would have cost.",change:"Change",compared_series:"Earlier period",device:"Device",energy:"Energy",rate:"Rate",total:"Total",grid:"Grid",generation:"Generation",battery:"Battery",from_grid:"From the grid",from_generation:"From generation",from_battery:"From the battery",from_battery_grid:"From battery (grid)",of_which_stored_solar:"Of which stored generation",energy_used_came_from:"Where the {energy} of energy used came from",including_stored_solar:"including stored generation",energy_used:"Energy used",unaccounted:"Unaccounted",self_sufficiency_note:"Generation stored in the battery, such as solar, counts as your own. Battery energy charged from the grid does not, and is shown on its own.",household:"Household",generation_saved:"Generation saved",battery_saved:"Battery saved",exports_earned:"Exports earned",installation_note:"For the whole home: your own generation, your battery and your exports, measured against your current tariff. What the battery lost is taken off what it saved.",no_installation:"There is no generation or battery here, so nothing for an installation to have earned.",title_installation:"What your installation earned",title_plans:"Compare tariff plans",tab_summary:"Summary",tab_devices:"Devices",tab_tariffs:"Tariffs",plans_your_plan:"Current plan",plans_cheapest:"Cheapest",plans_on_now:"Your plan",plans_since:"Your plan since {date}",plans_until:"Your plan until {date}",plans_from:"Your plan from {date}",plans_archived_one:"{count} plan is archived and not shown. To bring it back, untick Archived in its settings.",plans_archived_many:"{count} plans are archived and not shown. To bring one back, untick Archived in its settings.",plans_energy:"Import cost",plans_export:"Export income",plans_daily:"Daily charges",plans_plan:"Plan",plans_you_pay:"What you pay",plans_you_earn:"What you earn",plans_market_price:"Market price",plans_export_rate:"Export",plans_per_day:"{amount}/day",plans_total:"Total",plans_without_group:"Buying everything",plans_without:"from the grid",plans_saves:"your installation saves you {amount}",plans_costs_more:"your installation costs you {amount} more",plans_vs_current:"vs current plan",plans_same_short:"The same",plans_in_credit:"{amount} in credit",plans_cheaper:"{amount} cheaper",plans_dearer:"{amount} dearer",plans_flows:"Imported {imported} and exported {exported} in this period.",plans_flows_compared:"Imported {imported} and exported {exported} in the hours compared.",plans_flows_import:"Imported {imported} in this period.",plans_flows_import_compared:"Imported {imported} in the hours compared.",plans_breakdown_hidden:"Import cost, export income and daily charges are shown on a wider screen.",plans_breakdown_hidden_import:"Import cost and daily charges are shown on a wider screen.",plans_breakdown_hidden_demand:"Import cost, export income, daily charges and demand charges are shown on a wider screen.",plans_breakdown_hidden_import_demand:"Import cost, daily charges and demand charges are shown on a wider screen.",plans_incomplete:"Not every hour has a price, so it cannot be compared. Edit the plan to finish its bands.",plans_note:"For the whole home: each plan priced at the electricity you actually imported and exported, as if your battery had run the same way. Prices are compared as you entered them.",plans_no_readings:"Your grid meters recorded nothing in this period, so there is nothing to compare.",plans_no_current:"Your current plan could not be priced for this period, so no plan is compared with it.",plans_current_daily_missing:"Plans are compared with your current plan once it has its daily charge: Settings > Repairs asks for it.",plans_your_prices:"The prices you pay",plans_your_export_price:"Your export price",plans_daily_missing:"Not given yet",plans_installation_saved:"Your installation saved you {saved}: on {plan}, buying everything from the grid, you'd have paid {without}, and you paid {paid}.",plans_installation_cost_more:"Your installation cost you {saved} more: on {plan}, buying everything from the grid, you'd have paid {without}, and you paid {paid}.",plans_installation_saved_current:"Your installation saved you {saved}: at your current plan's prices, buying everything from the grid, you'd have paid {without}, and you paid {paid}.",plans_installation_cost_more_current:"Your installation cost you {saved} more: at your current plan's prices, buying everything from the grid, you'd have paid {without}, and you paid {paid}.",plans_installation_hint:"To see what your installation saved you, tick The plan I'd be on without my installation in that plan's settings.",plans_demand:"Demand charges",plans_demand_missing:"No reading",plans_demand_note:"Demand charges are counted in Buying everything from the grid too, so what your installation saves leaves out what it saved by lowering your peak.",plans_no_price:"{sensors} recorded no statistics in this period, so it cannot be compared. Check it in Developer Tools > Statistics: a price sensor needs the state class measurement for Home Assistant to keep them.",plans_no_price_current:"{sensors} has no statistics for some of this period, so your current plan cannot be priced. To price those hours, add the plans you were on, each with the day it started, under Plans you've been on, in your current plan's settings. To keep its statistics from now on, give the sensor the state class measurement.",plans_current_history_from:"Hours your price sensors have no statistics for are priced at the plan you were on that day: {plans}.",plans_export_unpaid:"{amount} of export not paid: capped at each month's energy cost.",plans_export_carried:"{amount} of export carried forward and not yet used.",plans_left_out_meters:"Left out of every plan, daily charges included: {when}. Your grid meters recorded nothing then.",plans_left_out_price:"Left out of every plan, daily charges included: {when}. {sensor} recorded no statistics then. Check it in Developer Tools > Statistics.",plans_left_out_many:"Left out of every plan, daily charges included: {when}. {sources} recorded nothing then. Check any sensor named in Developer Tools > Statistics.",plans_your_grid_meters:"your grid meters",plans_stretch:"{from} to {to}",plans_stretch_kwh:"{from} to {to} ({kwh})",plans_left_out_impossible:"Left out of every plan, daily charges included: {when}. {sensor} recorded more than a home can use in an hour then. Correct it from Settings > Repairs.",plans_open:"Select a plan to see its total line by line, as a bill lists it.",plans_rate:"Rate",plans_used:"Used",plans_amount:"Amount",plans_day:"{days} day",plans_days:"{days} days",plans_unnamed_price:"Price",plans_export_beyond:"Export beyond its allowance",plans_capped:"Not paid under the export cap",plans_average:"average {rate}",plans_average_title:"{average} on average: your cheapest price is {cheapest} and your dearest {dearest}.",plans_average_title_market:"{average} on average: the cheapest hour you imported in was {cheapest}, and the dearest {dearest}.",plans_average_note:"The average is the import cost divided by the kWh imported: worked out from your use, not one of the plan's prices.",plans_market_hourly:"Market prices are applied hour by hour, at each hour's average.",plans_market_five_minutes:"Market prices are applied five minutes at a time.",plans_market_from:"Market prices are applied five minutes at a time from {date}, and hour by hour, at each hour's average, before that.",no_plans:"No tariff plans yet. Add one from the Home Energy Advisor integration, with Add tariff plan.",title_totals:"Cost summary",title_devices:"Cost by device",title_device_costs:"What each device cost",title_cost_over_time:"Cost over time",title_sources:"Where the energy came from",title_self_sufficiency:"Self-sufficiency",title_distribution:"Where the cost went",title_distribution_energy:"Where the energy went",no_devices:"No devices are being tracked yet.",no_devices_in_filter:"No tracked device matches what the page is showing.",title_filter:"Show",filter_everything:"Everything",filter_rooms:"Rooms",filter_floors:"Floors",filter_labels:"Labels",filter_devices:"Devices",filter_unfiled:"Not in one",device_untracked:"Untracked",hourly_shape_estimate:"One device's hourly shape is an estimate: each meter reading is spread across the hours it spanned, so cost may not land in the hour the energy was used.",still_accruing:"The last interval is still being counted, so its bar will grow. Figures are complete about twenty minutes behind the clock, which is how long meters are given to report.",statistics_failed:"Statistics could not be loaded.",loading:"Loading\u2026",no_picker:"Add an Energy date picker card to choose the range.",chart_not_loaded:"Home Assistant's chart component is not loaded. Adding any energy or statistics card to this dashboard will load it.",no_cost_in_period:"No cost recorded in this period.",no_energy_in_period:"No energy recorded in this period.",editor_title:"Title",editor_collection_key:"Energy period (collection key)",editor_devices:"Devices (all, if none are chosen)",editor_sort_by:"Order by",editor_layout:"Layout",editor_metric:"Measure by",editor_group_by_floor:"Group by floor",editor_group_by_area:"Group by area",editor_range:"Show the cost range as",editor_range_auto:"Automatic: a column where there is room",editor_range_rollover:"A rollover on Paid",editor_range_column:"Its own column",editor_hide_columns:"Columns to hide (Device and Paid are always shown)",title_bills:"Bills checked",bills_none:"No bills yet. Add one from the Home Energy Advisor integration, with Add bill.",bills_period_energy:"{period}: energy",bills_period_price:"{period}: price",bills_energy:"Energy",bills_price:"Price",bills_daily:"Daily charges",bills_per_day:"{amount}/day",bills_total:"Total",bills_export_energy:"Export: energy",bills_export_price:"Export: price",bills_export_credit:"Export: credit",bills_both:"Bill {bill}, charged {charged}",bills_low:"HEA is low",bills_high:"HEA is high",bills_tolerance:"Each figure is how far what HEA charged is from the bill. ! marks one further out than meter accuracy explains, 3% for energy and totals, or more than 1% out for a price or the daily charges. Hover over or tap a figure to see both.",bills_price_changed:"{bill}: HEA's recorded price for {period} changed on {day}.",bills_left_out:"{bill}: hours with no data were left out, so were not charged.",bills_no_current_plan:"{bill}: there is no current plan to check it against.",bills_no_price:"{bill}: the current plan has no price for some of its days, from {entities}.",bills_no_daily_charge:"{bill}: the current plan has no daily charge yet. Answer its Repair, or give it on the current plan's settings.",title_payback:"Payback",payback_none:"Nothing entered yet. Add what the installation cost from the Home Energy Advisor integration, with Add installation cost.",payback_spent:"Spent",payback_recovered:"Recovered",payback_to_recover:"Still to recover",payback_beyond:"Recovered beyond what it cost",payback_saved:"Saved, from your statistics",payback_typed:"Saved up to {day}, from your records",payback_rebates:"Rebates paid",payback_against:"What it saved is measured against {plan}.",payback_against_current:"What it saved is measured against your current plan, buying everything from the grid. If you would be on another plan without your installation, mark it in that plan's settings.",payback_paid_back:"Paid for itself in",payback_projected:"Pays for itself around",payback_after:"{years} after your first purchase",payback_so_far:"recovered so far",payback_share:"{share} recovered",payback_of:"{recovered} of {spent}",payback_today:"Today",payback_estimate:"An estimate: the last 12 months' saving carried on, counting rebates still to come on their days. It knows nothing of price changes, wear or repairs to come.",payback_not_on_course:"At the last 12 months' saving, it is not on course to pay for itself.",payback_too_soon:"A date it pays for itself by needs 12 whole months of saving, so it appears on {day}.",payback_unpriced_year:"No date it pays for itself by yet: some of the last 12 months could not be worked out.",payback_no_plan:"To work out what it saved, mark the plan you would be on without your installation, in that plan's settings.",payback_no_data:"{period}: no statistics, so no saving is counted. To cover it, add what the installation recovered before Home Energy Advisor.",payback_not_priced:"{period}: what it saved could not be worked out, because a plan could not be priced. The Tariffs tab says why."}),Ye=new Map,sr=new Map,or=r=>r?.locale?.language||r?.language||"en",E=r=>{let e=or(r);return Ye.has(e)||Ye.set(e,ho(r,e).then(t=>(sr.set(e,t),t))),Ye.get(e)},ho=async(r,e)=>{try{let{resources:t}=await r.callWS({type:"frontend/get_translations",language:e,category:tr,integration:[rr]});return Object.freeze({...qe,...uo(t)})}catch(t){return console.warn("home-energy-advisor: falling back to English labels",t),qe}},S=r=>sr.get(or(r))??qe,uo=r=>Object.fromEntries(Object.entries(r??{}).filter(([e,t])=>e.startsWith(er)&&t).map(([e,t])=>[e.slice(er.length),t])),h=(r,e)=>Object.entries(e).reduce((t,[s,o])=>t.replaceAll(`{${s}}`,o),r);var A=Object.freeze({energyUsed:"energy_used",actualCost:"actual_cost",costAtGridPrice:"cost_at_grid_price",energyFromGrid:"energy_from_grid",energyFromGeneration:"energy_from_generation",energyFromBattery:"energy_from_battery",energyFromBatterySolar:"energy_from_battery_solar",forgoneExport:"forgone_export"}),G=Object.freeze({costFloor:"lowest_possible_cost",costCeiling:"highest_possible_cost"}),Ve=()=>Object.fromEntries(Object.keys(A).map(r=>[r,0])),lr=1440*60*1e3,cr={hour:3600*1e3,day:lr},po=2,ne=(r,e)=>r?.statistics?.[e],ye=r=>A.costAtGridPrice in(r?.statistics??{}),dr=(r,e,t,s=!1)=>e==="costAtGridPrice"&&!ye(r)?ne(r,A.actualCost):e==="energyFromGrid"&&s?ne(r,A.energyUsed):ne(r,t),mo=r=>[A.energyFromGrid,A.energyFromGeneration,A.energyFromBattery].some(e=>e in(r?.statistics??{})),_o=r=>r.length>0&&!r.some(mo),ie=(r,e=[])=>{let t=x(r);return _o(t.length?t:e)},fo=(r,e)=>{let t=r.flatMap(s=>[...Object.values(A),...Object.values(G)].map(o=>ne(s,o)).filter(Boolean));return!e?.statistics||r.length===0?t:[...t,...Object.values(G).map(s=>ne(e,s)).filter(Boolean)]},hr=(r,e)=>{if(!e)return r;let t=new Map(e.devices.map(s=>[s.key,s]));return{...r,totals:{...r.totals,before:e.totals},devices:r.devices.map(s=>({...s,before:t.get(s.key)})),seriesBefore:go(e.series,r.period,e.period)}},go=(r,e,t)=>{if(!r?.length)return;let s=e.start.getTime()-t.start.getTime();return r.map(o=>({...o,start:new Date(o.start.getTime()+s),actualStart:o.start}))},F=({start:r,end:e})=>e-r>po*lr?"day":"hour",ar=(r,e,t)=>{if(e!=="day")return new Date(r.getTime()+t*cr.hour);let s=new Date(r);return s.setDate(s.getDate()+t),s},ur=(r,e)=>{if(!r.length||!e)return r;let t=F(e),s=new Map(r.map(n=>[n.start.getTime(),n])),o=r[0].start,a=[];for(let n=0;;n--){let l=ar(o,t,n);if(l.getTime()<e.start.getTime())break;a.push(s.get(l.getTime())??nr(l))}a.reverse();for(let n=1;;n++){let l=ar(o,t,n);if(l.getTime()>=e.end.getTime())break;a.push(s.get(l.getTime())??nr(l))}return a},nr=r=>({...Ve(),start:r,costSavings:0,accruing:!1}),ir=new WeakMap,yo=(r,e)=>{let t=r.connection??r,s=ir.get(t);s||(s=new Map,ir.set(t,s));let o=JSON.stringify(e),a=s.get(o);if(a)return a;let n=r.callWS(e).finally(()=>s.delete(o));return s.set(o,n),n},Ze=async(r,e,t,s,o=null)=>{let a=fo(e,s),n=a.length?await yo(r,{type:"recorder/statistics_during_period",start_time:t.start.toISOString(),end_time:t.end.toISOString(),statistic_ids:a,period:F(t),types:["change"]}):{},l=ie(r,e),i=wo(e.map(c=>vo(c,n,t,l)));return{period:t,gridOnly:l,devices:i,totals:ko(i),wholeHome:pr(s,n,t),series:bo(e,n,t,o,l)}},pr=(r,e,t)=>{if(!r)return;let s={};for(let[o,a]of Object.entries(G)){let n=e?.[ne(r,a)];if(!Array.isArray(n))return;s[o]=_r(n,t)}return s},bo=(r,e,t,s,o)=>{let a=new Map,n=new Set(r.filter(i=>i.gross).map(i=>i.key));for(let i of r.filter(c=>!n.has(c.upstream)))for(let[c,d]of Object.entries(A)){let m=e?.[dr(i,c,d,o)];for(let _ of mr(m,t)){let f=a.get(_.start)??Ve();f[c]+=_.change,a.set(_.start,f)}}let l=cr[F(t)]??0;return[...a.entries()].sort(([i],[c])=>i-c).map(([i,c])=>({...c,start:new Date(i),costSavings:c.costAtGridPrice-c.actualCost,accruing:s?i+l>s.getTime():!1}))},vo=(r,e,t,s)=>{let o=Object.fromEntries(Object.entries(A).map(([a,n])=>[a,_r(e?.[dr(r,a,n,s)],t)]));return{...r,...o,...pr(r,e,t),costSavings:o.costAtGridPrice-o.actualCost}},wo=r=>{let e=new Map;for(let t of r)t.upstream&&e.set(t.upstream,[...e.get(t.upstream)??[],t]);return r.map(t=>{if(!t.gross)return t;let s={...t};for(let o of Object.keys(A)){let a=(e.get(t.key)??[]).reduce((n,l)=>n-l[o],t[o]);s[o]=Math.abs(a)<xo(o)?0:a}return s.costSavings=s.costAtGridPrice-s.actualCost,s})},xo=r=>r.startsWith("energy")?5e-4:.005,mr=(r,{start:e,end:t})=>{if(!Array.isArray(r))return[];let s=[];for(let o of r){let a=new Date(o.start).getTime();a<e.getTime()||a>=t.getTime()||typeof o.change=="number"&&s.push({start:a,change:o.change})}return s},_r=(r,e)=>mr(r,e).reduce((t,s)=>t+s.change,0),ko=r=>({...r.reduce((t,s)=>{for(let o of Object.keys(t))t[o]+=s[o];return t},{...Ve(),costSavings:0}),...Eo(r)}),Eo=r=>{let e=Object.keys(G);return!r.length||!r.every(t=>e.every(s=>s in t))?{}:Object.fromEntries(e.map(t=>[t,r.reduce((s,o)=>s+o[t],0)]))};var $o=`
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
`,So=`
  .loss { color: var(--error-color, #db4437); }
  .gain { color: var(--success-color, #4caf50); }
`,M="(max-width: 767px)",$=class extends HTMLElement{static cardStyle="";static narrowQuery="";static titleKey="";_titleKey(){return this.constructor.titleKey}get _labels(){return S(this._hass)}constructor(){super(),this.attachShadow({mode:"open"}),this._state="loading",this._request=0}setConfig(e){if(e.devices!==void 0&&!Array.isArray(e.devices))throw new Error("`devices` must be a list of device keys");this._config=e,this._render()}set hass(e){this._hass=e,this._subscription?this._subscription.retry(e):this._subscribe(),this._refetchIfDevicesChanged()}connectedCallback(){this._render(),this._hass&&!this._subscription&&this._subscribe(),this._watchScreen()}disconnectedCallback(){this._subscription?.unsubscribe(),this._subscription=null,this._unfilter?.(),this._unfilter=null,this._screen?.removeEventListener?.("change",this._onScreenChange),this._screen=null}_watchScreen(){let{narrowQuery:e}=this.constructor;!e||this._screen||(this._screen=globalThis.matchMedia?.(e),this._onScreenChange??=()=>this._render(),this._screen?.addEventListener?.("change",this._onScreenChange))}_isNarrow(){return!!globalThis.matchMedia?.(M)?.matches}_subscribe(){this._subscription=Gt(this._hass,this._config?.collection_key,e=>{this._period=e,this._scheduleFetch()}),this._unfilter=Se(this._config?.collection_key,()=>this._scheduleFetch())}_scheduleFetch(){this._fetchPending||(this._fetchPending=!0,queueMicrotask(()=>{this._fetchPending=!1,this._fetch()}))}_refetchIfDevicesChanged(){let e=this._devices().map(t=>t.key).join(",");e!==this._deviceKeys&&(this._deviceKeys=e,this._period&&this._scheduleFetch())}_devices(){let e=x(this._hass),t=this._config?.devices,s=t?e.filter(a=>t.includes(a.key)):e,o=this._filter();return s.filter(a=>Kt(a,o))}_filter(){return fe(this._config?.collection_key)}_isFiltered(){return!!this._config?.devices||this._filter().kind!=="all"}async _fetch(){if(!this._hass||!this._period)return;let e=this._devices(),t=++this._request;if(await E(this._hass),e.length===0){this._state="empty",this._render();return}let s=this._isFiltered()?void 0:J(this._hass);try{let o=jt(this._hass),[a,n]=await Promise.all([Ze(this._hass,e,this._period,s,o),this._period.compare?Ze(this._hass,e,this._period.compare,s):void 0]);if(t!==this._request)return;this._result=hr(a,n),this._state="ready"}catch(o){if(t!==this._request)return;this._state="error",console.error(`${this.localName}: could not load statistics`,o)}this._render()}_render(){let e=ee(this._hass);this.shadowRoot.innerHTML=`
      <style>${$o}${this.constructor.cardStyle}${So}</style>
      <ha-card>
        <div class="body" data-state="${this._state}">${this._content(e)}</div>
      </ha-card>
    `;let t=this._config?.title??this._labels[this._titleKey()];t&&this._writeHeader(t,e),this._afterRender()}_writeHeader(e,t){let s=this.shadowRoot.querySelector("ha-card"),o=this._headerChip(t);if(o===void 0){s.setAttribute("header",e);return}s.insertAdjacentHTML("afterbegin",`<div class="card-header" style="display: flex; justify-content: space-between;
         align-items: center; gap: var(--hea-space-s); padding-bottom: 0;">
        <span class="title">${p(e)}</span>
        <span class="chip">${p(o)}</span>
      </div>`)}_headerChip(){}_afterRender(){}_content(e){return this._state==="loading"?`<p class="message" role="status">${this._labels.loading}</p>`:this._state==="empty"?`<p class="message">${this._labels.no_devices}</p>`:this._state==="error"?`<p class="message">${this._labels.statistics_failed}</p>`:`${this._body(e)}${this._caption(e)}`}_caption(e){let t=this._period?.fallback?`<div class="hint">${this._labels.no_picker}</div>`:"";return`<div class="period">${this._periodLabel(e)}</div>${t}`}_periodLabel(e){let t=L(this._period,e),s=this._period?.compare;return s?h(this._labels.compared_period,{period:t,compared:L(s,e)}):t}},g=(r,e,{name:t,description:s})=>{customElements.get(r)||customElements.define(r,e),globalThis.customCards=globalThis.customCards??[],globalThis.customCards.some(o=>o.type===r)||globalThis.customCards.push({type:r,name:t,description:s})};var Ao={title:"editor_title",collection_key:"editor_collection_key",devices:"editor_devices",sort_by:"editor_sort_by",layout:"editor_layout",metric:"editor_metric",group_by_floor:"editor_group_by_floor",group_by_area:"editor_group_by_area",range:"editor_range",hide_columns:"editor_hide_columns"},y=class extends HTMLElement{constructor(){super(),this.attachShadow({mode:"open"})}setConfig(e){this._config=e,this._render()}set hass(e){this._hass=e,this._render(),E(e).then(()=>this._render())}_extraSchema(){return[]}_render(){if(!this._config)return;let e=this.shadowRoot.querySelector("ha-form");e||(e=document.createElement("ha-form"),e.computeLabel=t=>S(this._hass)[Ao[t.name]]??t.name,e.addEventListener("value-changed",t=>this._report(t.detail.value)),this.shadowRoot.append(e)),e.hass=this._hass,e.data=this._config,e.schema=this._schema()}_schema(){return[{name:"title",selector:{text:{}}},{name:"collection_key",selector:{text:{}}},{name:"devices",selector:{select:{multiple:!0,mode:"list",options:x(this._hass).map(e=>({value:e.key,label:e.name}))}}},...this._extraSchema()]}_report(e){this.dispatchEvent(new CustomEvent("config-changed",{detail:{config:To({...this._config,...e})},bubbles:!0,composed:!0}))}},To=r=>Object.fromEntries(Object.entries(r).filter(([,e])=>e!==""&&e!==void 0&&e!==null&&!(Array.isArray(e)&&e.length===0))),w=(r,e)=>{customElements.get(r)||customElements.define(r,e)};var T=class extends ${static chartTag="ha-chart-base";static bearingCard={type:"statistics-graph",entities:[]};static emptyKey="no_cost_in_period";static chartHeight="clamp(320px, 40vw, 480px)";static cardStyle=`
    ha-chart-base { display: block; --chart-max-height: none; }
  `;constructor(){super(),this._chartReady=!!customElements.get(this.constructor.chartTag)}getCardSize(){return 6}connectedCallback(){super.connectedCallback(),this._chartReady||this._loadChartComponent()}async _loadChartComponent(){let{chartTag:e,bearingCard:t}=this.constructor;customElements.whenDefined(e).then(()=>{this._chartReady=!0,this._render()});try{await(await globalThis.loadCardHelpers?.())?.createCardElement(t)}catch(s){console.warn(`${e}: could not be loaded`,s)}}_isEmpty(){return(this._result?.series??[]).length===0}_body(){return this._chartReady?this._isEmpty()?`<p class="message">${this._labels[this._emptyKey()]}</p>`:this._chartMarkup():`<p class="message">${this._labels.chart_not_loaded}</p>`}_emptyKey(){return this.constructor.emptyKey}_chartMarkup(){return'<ha-chart-base chart-type="bar"></ha-chart-base>'}_afterRender(){let e=this.shadowRoot.querySelector(this.constructor.chartTag);e&&(e.hass=this._hass,this._draw(e))}_chartHeight(){return this.constructor.chartHeight}_draw(e){e.height=this._chartHeight(),e.data=this._series(),e.options=this._options(this._chartLocale())}_chartLocale(){return ee(this._hass)}_colour({variable:e,fallback:t}){return getComputedStyle(this).getPropertyValue(e).trim()||t}};var Oo=/^#([\da-f]{3}|[\da-f]{6})$/i,Co=/^rgba?\(([^)]+)\)$/i,Xe=r=>{let e=Oo.exec(String(r).trim());if(e){let o=e[1];return(o.length===3?[...o].map(n=>n+n):[0,2,4].map(n=>o.slice(n,n+2))).map(n=>Number.parseInt(n,16))}let t=Co.exec(String(r).trim());if(!t)return;let s=t[1].split(/[\s,/]+/).filter(Boolean).slice(0,3).map(Number);return s.length===3&&s.every(Number.isFinite)?s:void 0},H=(r,e)=>{let t=Xe(String(r).trim());return t?`rgba(${t.join(", ")}, ${e})`:r},Do=([r,e,t])=>(.2126*r+.7152*e+.0722*t)/255,le=r=>{let e=Xe(Fo(r));return e?Do(e)>.5:!1},Fo=r=>{let e=[r,r?.ownerDocument?.documentElement].filter(Boolean);for(let t of e){let s=getComputedStyle(t),o=s.getPropertyValue("--primary-text-color").trim()||s.color;if(Xe(o))return o}return""};var Te=Object.freeze({variable:"--primary-color",fallback:"#03a9f4"}),j=Object.freeze({variable:"--success-color",fallback:"#4caf50"}),Io=Object.freeze({paid:"paid",would_have_paid:"would-have-paid",saved:"saved"}),Oe=`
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
`,Ce=r=>{let e=typeof r=="string"?Io[r]:void 0;return e?`<span class="swatch ${e}" aria-hidden="true"></span>`:""};var B=(r,e,t,{bold:s=!1}={})=>{let o=document.createElement("div");o.style.display="flex",o.style.justifyContent="space-between",o.style.gap="16px",s&&(o.style.fontWeight="bold");let a=document.createElement("span");a.textContent=r;let n=document.createElement("span");return n.textContent=e,n.style.fontVariantNumeric="tabular-nums",t&&(n.style.color=t),o.append(a,n),o},Ro=r=>{let e=document.createElement("span");return e.style.display="inline-block",e.style.width="10px",e.style.height="10px",e.style.borderRadius="10px",e.style.marginInlineEnd="4px",e.style.verticalAlign="middle",e.style.backgroundColor=r,e},De=(r,e,t,s)=>{let o=B(e,t,s);return o.firstChild.prepend(Ro(r)),o},ce=r=>{let e=document.createElement("div");return e.textContent=r,e.style.fontWeight="bold",e.style.textAlign="center",e.style.marginBottom="4px",e},fr=r=>{let e=document.createElement("div");return e.textContent=r,e.style.marginTop="4px",e.style.maxWidth="260px",e.style.whiteSpace="normal",e.style.opacity="0.7",e};var vr="hea-cost-over-time-card",wr=`${vr}-editor`,No={hour:3600*1e3,day:1440*60*1e3},Lo=50,Mo=.5,Ho=(r,e)=>{if(!r.length||!e)return 0;let t=No[F(e)]??0,s=r.length>=2?r[1].start.getTime()-r[0].start.getTime():void 0;return(s?Math.min(s,t):t)/2},K={paid:{id:"paid",name:"paid",...Te},saved:{id:"saved",name:"saved",...j}},xr={variable:"--error-color",fallback:"#db4437"},Po={gain:{variable:"--success-color",fallback:"#4caf50"},loss:xr},Qe=r=>r.value?.[1]??0,Go=r=>r.value?.[2],jo=.45,Fe={id:"before",name:"compared_series",variable:"--secondary-text-color",fallback:"#727272"},Je=class extends T{static titleKey="title_cost_over_time";static getConfigElement(){return document.createElement(wr)}_series(){let e=ur(this._result?.series??[],this._result?.period),t=this._colour(xr),s=this._labels,o=this._result?.seriesBefore,a=Ho(e,this._result?.period),n={...br(K.paid,this._colour(K.paid),s),data:e.map(i=>gr(i,yr(i,i.actualCost,a)))},l={...br(K.saved,this._colour(K.saved),s),data:e.map(i=>{let c=yr(i,i.costSavings,a),d=i.costSavings<0?kr(t):void 0;return gr(i,c,d)})};return[...ke(this._result?.gridOnly?[n]:[n,l]),...o?.length?[{id:Fe.id,name:s[Fe.name],type:"line",symbol:"none",lineStyle:{type:"dashed",width:2},itemStyle:{color:this._colour(Fe)},data:o.map(i=>[i.start.getTime()+a,i.costAtGridPrice])}]:[]]}_caption(e){return`${super._caption(e)}${this._stillAccruingNote()}`+this._accrualNote()}_stillAccruingNote(){return(this._result?.series??[]).some(e=>e.accruing)?`<div class="hint">${this._labels.still_accruing}</div>`:""}_accrualNote(){return this._devices().length!==1||!this._period||F(this._period)!=="hour"?"":`<div class="hint">${this._labels.hourly_shape_estimate}</div>`}_tooltipFor(e,t){let s=(Array.isArray(e)?e:[e]).filter(i=>i.componentSubType==="bar"),o=s.filter(i=>Qe(i)!==0);if(!o.length)return;let a=this._bucketAt(s.map(Go).find(i=>i!==void 0)),n=document.createElement("div");n.append(ce(this._spanOf(a,t)));for(let i of o)n.append(this._tooltipRowFor(i,t));let l=s.reduce((i,c)=>i+Qe(c),0);return o.length>1&&n.append(B(this._labels.would_have_paid,u(l,t),void 0,{bold:!0})),a?.accruing&&n.append(fr(this._labels.still_accruing)),n}_tooltipRowFor(e,t){let s=Qe(e),o=e.seriesId===K.saved.id?k(s,t):"",a=o==="loss"?this._labels.lost:e.seriesName;return De(e.color,a,u(s,t),o?this._colour(Po[o]):void 0)}_bucketAt(e){if(e!==void 0)return(this._result?.series??[]).find(t=>t.start.getTime()===e)}_spanOf(e,t){return!e||!this._period?"":Vt(e.start,F(this._period),t)}_headerChip(e){let t=this._result?.totals?.actualCost;return Number.isFinite(t)&&!this._isEmpty()?u(t,e):""}_axisBounds(){if(!this._period)return{};let{start:e,end:t}=this._period,s=new Date(t.getTime()-1);return F(this._period)==="hour"?s.setMinutes(30,0,0):(s.getHours()===0&&s.setHours(s.getHours()-1),s.setHours(0,0,0,0)),{min:e.getTime(),max:s.getTime()}}_options(e){let t=this._labels;return{xAxis:{type:"time",...this._axisBounds()},grid:{top:15,bottom:0,left:1,right:1,containLabel:!0},yAxis:{type:"value",name:z(e),nameGap:2,nameTextStyle:{align:"left"},boundaryGap:[0,0],splitNumber:5,splitLine:{show:!0},axisLabel:{formatter:s=>U(s,e),hideOverlap:!0}},tooltip:{trigger:"axis",axisPointer:{type:"shadow"},formatter:s=>this._tooltipFor(s,e)},legend:{show:!0,type:"custom",data:[K.paid,K.saved,...this._result?.seriesBefore?.length?[Fe]:[]].map(s=>({id:s.id,name:t[s.name],itemStyle:{color:this._colour(s)}}))}}}},gr=(r,e,t=void 0)=>r.accruing?{value:e,itemStyle:{...t,opacity:jo}}:t?{value:e,itemStyle:t}:e,yr=(r,e,t)=>[r.start.getTime()+t,e,r.start.getTime()],br=({id:r,name:e},t,s)=>({id:r,name:s[e],type:"bar",stack:"cost",barMaxWidth:Lo,itemStyle:kr(t)}),kr=r=>({color:H(r,Mo),borderColor:r,borderWidth:1}),et=class extends y{},Bo=()=>{w(wr,et),g(vr,Je,{name:"Home Energy Advisor: Cost over time",description:"What the period cost, stacked against what it would have cost at grid price."})};Bo();var Ie=(r,e)=>{let t=e?.statistics?.cost_savings;return!!(t&&r?.states?.[t])},Er=(r,e)=>({costSavings:r?.statistics?.cost_savings,batterySavings:r?.statistics?.battery_savings,lossesPaid:(e??[]).filter(t=>!t.untracked&&!t.upstream).filter(t=>!ye(t)).map(t=>t.statistics?.actual_cost).filter(Boolean)}),$r=(r,e)=>{let t=e?.cost_sensors??{},s=[];for(let o of r?.energy_sources??[]){if(o?.type!=="grid")continue;let a=Array.isArray(o.flow_to)?o.flow_to:[o];for(let n of a){let l=n?.stat_compensation||n?.stat_energy_to&&t[n.stat_energy_to];l&&!s.includes(l)&&s.push(l)}}return s},Sr=r=>[r.costSavings,r.batterySavings,...r.lossesPaid??[],...r.exportsEarned??[]].filter(Boolean),Ar=(r,e,t)=>{let s=_=>Wo(r?.[_],t),o=s(e.costSavings),a=!!e.batterySavings,n=a?s(e.batterySavings):0,l=(e.lossesPaid??[]).reduce((_,f)=>_+s(f),0),i=e.exportsEarned??[],c=o-n,d=a?n-l:void 0,m=i.length?i.reduce((_,f)=>_+s(f),0):void 0;return{generationSaved:c,batterySaved:d,exportsEarned:m,total:c+(d??0)+(m??0)}},Wo=(r,{start:e,end:t})=>{if(!Array.isArray(r))return 0;let s=0;for(let o of r){let a=new Date(o.start).getTime();a<e.getTime()||a>=t.getTime()||typeof o.change=="number"&&(s+=o.change)}return s};var ot="hea",Cr="Home Energy Advisor",Uo="mdi:home-lightning-bolt",Tr=`ll-strategy-dashboard-${ot}`,Or=`ll-strategy-view-${ot}`,O=4,Dr=[{type:"custom:hea-totals-card"},{type:"custom:hea-devices-card",sort_by:"actual_cost"}],Fr=[{type:"custom:hea-cost-over-time-card"},{type:"custom:hea-sources-card",sort_by:"energy_used"}],Ir=[{type:"custom:hea-device-costs-card"},{type:"custom:hea-distribution-card"},{type:"custom:hea-self-sufficiency-card"}],zo={type:"custom:hea-installation-card"},Ko=new Set(["custom:hea-sources-card","custom:hea-self-sufficiency-card"]),Re=(r,e)=>e?r.filter(t=>!Ko.has(t.type)):r,Yo={type:"custom:hea-payback-card"},Rr=(r,e)=>[...Ie(r,J(r))?[zo]:[],...e.costs?[Yo]:[]],qo=r=>({...r,grid_options:{columns:"full",rows:"auto"}}),C=(r,e)=>({type:"grid",column_span:e,cards:r.map(qo)}),Vo=()=>({card:{type:"horizontal-stack",cards:[{type:"energy-date-selection",vertical_opening_direction:"up"},{type:"custom:hea-filter-card"}]},max_width:1600}),Nr=r=>({type:"sections",max_columns:O,sections:[{type:"grid",cards:[{type:"markdown",content:S(r).no_devices}]}]}),Zo={type:"custom:hea-plans-card"},Xo=async r=>{try{let e=await r.callWS({type:"home_energy_advisor/list_plans"});return{plans:Array.isArray(e?.plans)&&e.plans.some(t=>!t.current),bills:(e?.bills??0)>0,costs:(e?.installation_costs??0)>0}}catch{return{plans:!1,bills:!1,costs:!1}}},Qo={type:"custom:hea-bills-card"},Lr=({plans:r,bills:e})=>[...r?[C([Zo],O)]:[],...e?[C([Qo],O)]:[]],Mr=r=>({type:"sections",max_columns:O,sections:r.filter(e=>e.cards.length>0),footer:Vo()}),Jo=(r,e)=>{if(x(r).length===0)return Nr(r);let t=ie(r);return Mr([C(Dr,O),C(Re(Fr,t),O/2),C(Re([...Ir,...Rr(r,e)],t),O/2),...Lr(e)])},[ea,ta]=Dr,[ra,sa]=Fr,[oa,aa,na]=Ir,tt=(r,{path:e,titleKey:t,icon:s},o)=>({...Mr(o),path:e,title:S(r)[t],icon:s}),ia=(r,e)=>{if(x(r).length===0)return[Nr(r)];let t=ie(r),s=Rr(r,e),o=[tt(r,{path:"summary",titleKey:"tab_summary",icon:"mdi:view-dashboard"},[C([ea],O),C([ra,...s],O/2),C(Re([aa,na],t),O/2)]),tt(r,{path:"devices",titleKey:"tab_devices",icon:"mdi:format-list-bulleted"},[C([ta],O),C([oa],O/2),C(Re([sa],t),O/2)])];return(e.plans||e.bills)&&o.push(tt(r,{path:"tariffs",titleKey:"tab_tariffs",icon:"mdi:cash-multiple"},Lr(e))),o},Hr=async r=>{let[,e]=await Promise.all([E(r),Xo(r)]);return e},rt=class extends HTMLElement{static async generate(e,t){return{views:ia(t,await Hr(t))}}static noEditor=!0;static getCreateSuggestions(){return{title:Cr,icon:Uo}}},st=class extends HTMLElement{static async generate(e,t){return Jo(t,await Hr(t))}},la=r=>{globalThis.customStrategies=globalThis.customStrategies??[],globalThis.customStrategies.some(e=>e.type===r.type)||globalThis.customStrategies.push(r)},ca=()=>{customElements.get(Tr)||customElements.define(Tr,rt),customElements.get(Or)||customElements.define(Or,st),la({type:ot,strategyType:"dashboard",name:Cr,description:"What each device cost to run, and what solar and the battery saved."})};ca();var at=Object.keys(A),da=Object.keys(G),Pr=r=>{let e=new Map;for(let t of r){if(!t.upstream)continue;let s=e.get(t.upstream);s?s.push(t):e.set(t.upstream,[t])}return e},nt=(r,e)=>({...r,key:`${r.key}${ha}`,name:`${r.name} ${e.device_untracked}`,upstream:r.key,untracked:!1,gross:!1,residualOf:r.key}),ha="__untracked",Gr=(r,e)=>r.gross&&at.every(t=>!r[t])?[]:[nt(r,e)],ua=r=>{let e=Object.fromEntries(at.map(t=>[t,0]));for(let t of r)for(let s of at)e[s]+=t[s]??0;for(let t of da)e[t]=r.every(s=>typeof s[t]=="number")?r.reduce((s,o)=>s+o[t],0):void 0;return e.costSavings=e.costAtGridPrice-e.actualCost,e},Ne=(r,e)=>{let t=Pr(r);return t.size===0?r:r.flatMap(s=>t.has(s.key)?Gr(s,e):[s])},jr=(r,e,t=s=>s)=>{let s=Pr(r);if(s.size===0)return t(r).map(a=>({device:a,depth:0}));let o=(a,n)=>{if(!s.has(a.key))return[{device:a,depth:n}];let i=t([...s.get(a.key),...Gr(a,e)]).flatMap(d=>o(d,n+1)),c=i.filter(d=>!d.device.subtotal).map(d=>d.device);return[{device:{...a,...ua(c),subtotal:!0},depth:n},...i]};return t(r.filter(a=>!a.upstream)).flatMap(a=>o(a,0))};var I=Object.freeze(["#0072b2","#e69f00","#009e73","#cc79a7","#56b4e9","#d55e00","#8c6bb1","#3d9970"]),pa=Object.freeze(["#4b46b3","#8d9b1f","#00a2ab","#b07ad2","#7fa0ee","#a8761b","#b26596","#5b8f3f"]),it=Object.freeze([I,pa]),Fi=I.length*it.length,de=Object.freeze({variable:"--secondary-text-color",fallback:"#8a8a8a"}),he=r=>{let e=(r??[]).filter(t=>!t.untracked).map(t=>t.key).sort(ma);return new Map(e.map((t,s)=>{let o=Math.floor(s/I.length)%it.length;return[t,it[o][s%I.length]]}))},ma=(r,e)=>r===e?0:r<e?-1:1;var Le=(r,e,t)=>{let s=r<0?e.lost_share:e.saved_share;return h(s,{percent:P(Math.abs(r),t)})},_a=({costSavings:r,costAtGridPrice:e})=>{if(!(!Number.isFinite(r)||!Number.isFinite(e))&&!(e<=0))return r/e},be=[{at:0,hue:3,light:48,dark:62},{at:.5,hue:35,light:46,dark:68},{at:1,hue:142,light:31,dark:76}],Br={light:85,dark:70},fa=.7,Wr=(r,e,t)=>r+(e-r)*t,ga=.6,ya=(r,e)=>{let t=be.findIndex(l=>r<=l.at);if(t<=0)return{hue:be[0].hue,lightness:be[0][e]};let s=be[t-1],o=be[t],a=(r-s.at)/(o.at-s.at),n=t===1?a:a**ga;return{hue:Wr(s.hue,o.hue,n),lightness:Wr(s[e],o[e],a)}},Ur=.05,Y=r=>Math.round(r*10)/10,lt=(r,{dark:e=!1,weight:t=1}={})=>{let s=e?"dark":"light",{hue:o,lightness:a}=ya(Math.min(1,Math.max(0,r)),s),n=Br[s]*t**fa;return{text:`hsl(${Y(o)}, ${Y(n)}%, ${Y(a)}%)`,edge:`hsla(${Y(o)}, ${Y(Br[s])}%, ${Y(a)}%, ${Y(t)})`}},Me=(r,{dark:e=!1}={})=>{let t=o=>Math.max(0,o?.costAtGridPrice??0),s=Math.max(0,...(r??[]).map(t));return o=>{let a=_a(o??{});if(a===void 0||s<=0)return;let n=Math.min(1,t(o)/s),l=n*(1+Ur)/(n+Ur);return{rate:a,...lt(a,{dark:e,weight:l})}}};var Xr="hea-device-costs-card",Qr=`${Xr}-editor`,zr={variable:"--error-color",fallback:"#db4437"},ba={variable:"--secondary-text-color",fallback:"#727272"},va="earlier-period",wa=["auto","vertical","horizontal"],xa="paid",ct="saved",Kr="before",ka=30,Ea=46,$a=64,Sa=240,Aa=24,Ta=12,Oa=2,Ca=10,Da=300,Fa=120,Ia="40vw",Ra={left:8,right:16,top:8,bottom:28,containLabel:!0},Yr=1.5,qr=.8,Vr=.45,Zr=.22,Na=/:(?:paid|saved|before)$/,La={gain:{variable:"--success-color",fallback:"#4caf50"},loss:{variable:"--error-color",fallback:"#db4437"}},Ma=(r,e,t,s,o,a,n)=>{let l=document.createElement("div");if(l.append(ce(e),B(s.paid,u(r.actualCost,t))),!n){let d=k(r.costSavings,t);l.append(B(r.costSavings<0?s.lost:s.saved,u(r.costSavings,t),d?o(d):void 0),B(s.would_have_paid,u(r.costAtGridPrice,t)));let m=Ha(a,t,s);m&&l.append(m)}let i=Pa(r,t,s,o);i&&l.append(i);let c=Ga(r,t,s);return c&&l.append(c),l},Ha=(r,e,t)=>{if(!r)return;let s=document.createElement("div");return s.style.marginTop="4px",s.style.color=r.text,s.textContent=Le(r.rate,t,e),s},Pa=(r,e,t,s)=>{let o=r.before?.actualCost;if(!Number.isFinite(o)||!Number.isFinite(r.actualCost))return;let a=r.actualCost-o,n=re("actualCost",a,e);return B(t.change,h(t.compared,{change:te(a,e),before:u(o,e)}),n?s(n):void 0)},Ga=({costFloor:r,costCeiling:e},t,s)=>{if(![r,e].every(a=>Number.isFinite(a)))return;let o=document.createElement("div");return o.style.marginTop="4px",o.style.opacity="0.75",o.textContent=h(s.range_device,{range:se([r,e],t)}),o},dt=class extends T{static titleKey="title_device_costs";static narrowQuery=M;static getConfigElement(){return document.createElement(Qr)}_isEmpty(){return this._ranked().every(e=>!e.costAtGridPrice&&!e.actualCost)}_caption(e){let t=super._caption(e);return this._isEmpty()?t:`${t}<div class="hint">${this._labels.device_costs_note}</div>`}_ranked(){return Ne(this._result?.devices??[],this._labels).sort((e,t)=>t.actualCost-e.actualCost||e.name.localeCompare(t.name))}_colourFor(e){if(e.untracked)return this._colour(de);let t=e.residualOf??e.key;return this._colours().get(t)??I[0]}_colours(){return he(x(this._hass))}_verdicts(){return Me(this._ranked(),{dark:le(this)})}_sideways(){let e=this._config?.layout;return e==="horizontal"?!0:e==="vertical"?!1:this._isNarrow()}_comparing(){return this._ranked().some(e=>e.before)}_series(){let e=this._sideways()?this._sidewaysSeries():this._standingSeries();return ke(this._result?.gridOnly?e.filter(({id:t})=>t!==ct&&!t.endsWith(`:${ct}`)):e)}_sidewaysSeries(){let e=this._ranked(),t=this._colour(zr),s=this._labels,o=a=>this._colourFor(a);return[{id:xa,name:s.paid,type:"bar",stack:"cost",data:e.map(a=>({value:a.actualCost,itemStyle:{color:H(o(a),qr)}}))},{id:ct,name:s.saved,type:"bar",stack:"cost",data:e.map(a=>{let n=a.costSavings<0?t:o(a);return{value:a.costSavings,itemStyle:{color:H(n,Zr),borderColor:n,borderWidth:Yr}}})},...this._comparing()?[{id:Kr,name:s.compared_series,type:"bar",stack:"earlier",data:e.map(a=>({value:a.before?a.before.actualCost:null,itemStyle:{color:H(o(a),Vr)}}))}]:[]]}_standingSeries(){let e=this._colour(zr);return this._ranked().flatMap(t=>{let s=this._colourFor(t),o=t.costSavings<0?e:s,a=t.name;return[{id:`${t.key}:paid`,name:a,type:"bar",stack:t.key,itemStyle:{color:H(s,qr)},data:[t.actualCost]},{id:`${t.key}:saved`,name:a,type:"bar",stack:t.key,itemStyle:{color:H(o,Zr),borderColor:o,borderWidth:Yr},data:[t.costSavings]},...t.before?[{id:`${t.key}:before`,name:a,type:"bar",stack:`${t.key}:before`,itemStyle:{color:H(s,Vr)},data:[t.before.actualCost]}]:[]]})}_tooltipFor({seriesId:e,dataIndex:t},s){let o=this._ranked(),a=this._sideways()?o[t]:o.find(n=>n.key===String(e??"").replace(Na,""));return a?Ma(a,a.name,s,this._labels,n=>this._colour(La[n]),this._verdicts()(a),this._result?.gridOnly):void 0}_earlierKey(){if(!this._comparing())return[];let e=this._labels.compared_series,t={color:this._colour(ba)};return this._sideways()?[{id:Kr,name:e,itemStyle:t}]:[{id:va,secondaryIds:this._ranked().filter(s=>s.before).map(s=>`${s.key}:before`),name:e,itemStyle:t}]}_chartHeight(){if(this._sideways()){let t=this._ranked().length,s=this._comparing()?Ea:ka;return`${Math.max(Sa,$a+t*s)}px`}let e=Da+this._legendHeight();return`clamp(${e}px, ${Ia}, ${e+Fa}px)`}_legendHeight(){let e=Math.min(this._ranked().length,Ca)+this._earlierKey().length;return Math.ceil(e/Oa)*Aa+Ta}_options(e){return this._sideways()?this._sidewaysOptions(e):this._standingOptions(e)}_sidewaysOptions(e){let t=this._earlierKey();return{xAxis:{type:"value",name:z(e),axisLabel:{formatter:s=>U(s,e),hideOverlap:!0}},yAxis:{type:"category",data:this._ranked().map(s=>s.name),inverse:!0},grid:Ra,tooltip:{trigger:"item",formatter:s=>this._tooltipFor(s,e)},...t.length?{legend:{show:!0,type:"custom",data:t}}:{}}}_standingOptions(e){return{xAxis:{type:"category",data:[L(this._period,e)]},yAxis:{type:"value",name:z(e),nameGap:2,nameTextStyle:{align:"left"},axisLabel:{formatter:t=>U(t,e),hideOverlap:!0}},tooltip:{trigger:"item",formatter:t=>this._tooltipFor(t,e)},legend:{show:!0,type:"custom",data:[...this._ranked().map(t=>({id:`${t.key}:paid`,secondaryIds:[`${t.key}:saved`,...t.before?[`${t.key}:before`]:[]],name:t.name,itemStyle:{color:this._colourFor(t)}})),...this._earlierKey()]}}}},ht=class extends y{_extraSchema(){return[{name:"layout",selector:{select:{mode:"dropdown",options:wa}}}]}},ja=()=>{w(Qr,ht),g(Xr,dt,{name:"Home Energy Advisor: Device costs (chart)",description:"What each device cost over the selected period, dearest first."})};ja();var ve=`${Oe}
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
  /* Under the name too, which is a heading cell rather than a td (HEA-352). */
  tbody th, tbody td { border-bottom: 1px solid var(--divider-color, #e0e0e0); }
  tbody tr:last-child > * { border-bottom: none; }
  tfoot th, tfoot td {
    font-weight: 500;
    border-top: 2px solid var(--divider-color, #e0e0e0);
  }
`,Ba=(r,e,t,s)=>(r==="costSavings"?k(t,s):re(e,t,s))??"",ut=({classes:r=[],styles:e=[]})=>{let t=r.filter(Boolean),s=e.filter(Boolean);return(t.length?` class="${t.join(" ")}"`:"")+(s.length?` style="${s.join("; ")}"`:"")},Jr=r=>r?`box-shadow: inset ${Wa} 0 0 ${r.edge}`:"",Wa="4px",q=class extends ${static columns=[];static sorts={};static defaultSort="";static cardStyle=ve;setConfig(e){let{sorts:t}=this.constructor;if(e.sort_by!==void 0&&!(e.sort_by in t))throw new Error(`\`sort_by\` must be one of: ${Object.keys(t).join(", ")}`);super.setConfig(e)}getCardSize(){return 3+Math.ceil((this._result?.devices.length??3)/2)}_columns(){return this.constructor.columns}_summedColumns(){return this._columns()}_body(e){let t=this._columns(),s=this._verdictScale();return`
      <div class="scroll">
        <table>
          <thead><tr>${t.map(o=>this._heading(o,e)).join("")}</tr></thead>
          <tbody>${this._ranked().map(({device:o,depth:a})=>this._row(o,e,s,a)).join("")}</tbody>
          <tfoot>${this._total(e,s)}</tfoot>
        </table>
      </div>`}_verdictScale(){if(this._columns().some(e=>e.carriesVerdict))return Me(this._result?.devices??[],{dark:le(this)})}_heading({label:e},t){let s=this._labels;if(typeof e!="function")return`<th>${Ce(e)}${s[e]}</th>`;let{text:o,unit:a}=e(t,s);return`<th>${o} <span class="unit">${p(a)}</span></th>`}_rank(e){let{sorts:t,defaultSort:s}=this.constructor,{field:o}=t[this._config?.sort_by??s];return[...e].sort((a,n)=>n[o]-a[o]||a.name.localeCompare(n.name))}_ranked(){return jr(this._result?.devices??[],this._labels,e=>this._rank(e))}_row(e,t,s,o){return`<tr${e.subtotal?' class="subtotal"':""}>${this._columns().map(n=>this._cell(n,e,t,s?.(e),o)).join("")}</tr>`}_cell(e,t,s,o,a){let{field:n,derive:l,format:i,reveal:c}=e;if(!i)return`<th scope="row"${ut({classes:[a?"inside":""],styles:[a?`--depth: ${a}`:"",Jr(o)]})}>${p(t.name)}</th>`;let d=l?l(t):t[n],m=this._revealed(i(d,s),c?.(t,s,this._labels));return`<td${this._figureAttributes(e,d,o,s)}>${m}</td>`}_figureAttributes({field:e,tone:t,muted:s,carriesVerdict:o},a,n,l){let i=o?this._verdictOn(n,l):null;return ut({classes:[Ba(e,t,a,l),s?"muted":""],styles:[i?.style]})+(i?` title="${p(i.title)}"`:"")}_revealed(e,t){return t?`<span class="reveal" tabindex="0" aria-label="${p(t.label)}">${e}<span class="revealed" aria-hidden="true">${p(t.text)}</span></span>`:e}_total(e,t){let s=this._sumOfShown(),o=t?.(s);return`<tr>${this._columns().map(n=>{let{field:l,derive:i,format:c}=n;if(!c)return`<th scope="row"${ut({styles:[Jr(o)]})}>${this._labels.total}</th>`;let d=i?i(s):s[l];return`<td${this._figureAttributes(n,d,o,e)}>${c(d,e)}</td>`}).join("")}</tr>`}_verdictOn(e,t){return e?{style:`color: ${e.text}`,title:Le(e.rate,this._labels,t)}:null}_sumOfShown(){let e=[...new Set(this._summedColumns().flatMap(({field:n,fields:l,derive:i,format:c})=>c?i?l??[]:n?[n]:[]:[]))],t=Ne(this._result?.devices??[],this._labels),s=Object.fromEntries(this._summedColumns().flatMap(({fields:n,field:l,readField:i})=>i?(n??[l]).map(c=>[c,i]):[])),o=n=>t.reduce((l,i)=>{for(let c of e){let d=n(i);l[c]+=s[c]?s[c](d,c):d[c]}return l},Object.fromEntries(e.map(l=>[l,0]))),a=o(n=>n);return t.length>0&&t.every(n=>n.before)&&(a.before=o(n=>n.before)),a}},He=(r,e)=>[{name:"sort_by",selector:{select:{mode:"dropdown",options:Object.entries(r).map(([t,{label:s}])=>({value:t,label:e[s]}))}}}];var es="hea-devices-card",ts=`${es}-editor`,Ua=({actualCost:r,energyUsed:e})=>e>0?r/e:void 0,rs=r=>Object.values(G).every(e=>e in(r.statistics??{})),ss=r=>({field:r,fields:[r],derive:e=>!e.statistics||ye(e)?e[r]:void 0}),os={...ss("costAtGridPrice"),key:"would_have_paid",label:"would_have_paid",format:u,muted:!0},as={...ss("costSavings"),key:"saved",label:"saved",format:u},ue={key:"range",fields:["costFloor","costCeiling"],derive:({costFloor:r,costCeiling:e})=>[r,e],label:"range_column",format:se,readField:(r,e)=>Number.isFinite(r[e])?r[e]:r.actualCost},ns={key:"change",fields:["actualCost"],derive:({actualCost:r,before:e})=>e&&Number.isFinite(r)&&Number.isFinite(e.actualCost)?r-e.actualCost:void 0,label:"change",format:te,tone:"actualCost"},Pe={field:"actualCost",label:"paid",format:u,carriesVerdict:!0,reveal:(r,e)=>{if(!rs(r)||!ue.fields.every(s=>Number.isFinite(r[s])))return null;let t=se(ue.derive(r),e);return{text:t,label:`${u(r.actualCost,e)} (${t})`}}},pt={key:"could_have_earned",field:"forgoneExport",label:"forgone_column",format:u,muted:!0},mt=[{field:"name",label:"device"},{key:"energy",field:"energyUsed",label:"energy",format:b},Pe,ns,ue,os,as,pt,{key:"rate",derive:Ua,label:(r,e)=>({text:e.rate,unit:oe(r)}),format:ae}],is=mt.filter(r=>r.key),ls={actual_cost:{field:"actualCost",label:"paid"},cost_at_grid_price:{field:"costAtGridPrice",label:"would_have_paid"},cost_savings:{field:"costSavings",label:"saved"},energy_used:{field:"energyUsed",label:"energy_used"}},_t=class extends q{static titleKey="title_devices";static columns=mt;static sorts=ls;static defaultSort="actual_cost";static narrowQuery=M;static cardStyle=`${q.cardStyle}
    .disclosure {
      margin-top: var(--hea-space-m);
      color: var(--secondary-text-color);
      font-size: 0.8em;
    }
  `;static getConfigElement(){return document.createElement(ts)}setConfig(e){let t=e.hide_columns,s=is.map(o=>o.key);if(t!==void 0&&(!Array.isArray(t)||t.some(o=>!s.includes(o))))throw new Error(`\`hide_columns\` must be a list of: ${s.join(", ")}`);super.setConfig(e)}_hidden(){return new Set(this._config?.hide_columns??[])}_columns(){let e=this._hidden();return this._fillable().filter(t=>!e.has(t.key))}_summedColumns(){return this._fillable()}_fillable(){let e=this._rangeAsColumn(),t=new Set;e||t.add(ue),this._showsForgone()||t.add(pt),this._hasComparison()||t.add(ns);let s=!!this._result?.gridOnly;return s&&(t.add(os),t.add(as)),mt.filter(o=>!t.has(o)).map(o=>{if(o!==Pe)return o;let a=e?{...Pe,reveal:void 0}:Pe;return s?{...a,carriesVerdict:!1}:a})}_rangeAsColumn(){if(this._hidden().has(ue.key))return!1;let e=this._config?.range;return(e==="column"||e!=="rollover"&&!this._isNarrow())&&this._hasEveryBound()}_showsForgone(){return this._hasForgone()&&!this._isNarrow()}_hasComparison(){return(this._result?.devices??[]).some(e=>e.before)}_hasForgone(){return(this._result?.devices??[]).some(e=>(e.forgoneExport??0)>0)}_hasEveryBound(){let e=(this._result?.devices??[]).filter(rs);return e.length>0&&e.every(t=>ue.fields.every(s=>Number.isFinite(t[s])))}_body(e){return`${super._body(e)}${this._disclosure(e)}`}_disclosure(e){let t=[this._rangeDisclosure(e),this._forgoneNote()].filter(Boolean);return t.length?`<div class="disclosure">${t.join(" ")}</div>`:""}_forgoneNote(){return!this._hasForgone()||this._hidden().has(pt.key)?"":this._showsForgone()?this._labels.forgone_note:this._labels.forgone_hidden_note}_rangeDisclosure(e){if(this._hasEveryBound())return this._rangeNote();let t=this._result?.wholeHome;if(!t)return"";let s=se([t.costFloor,t.costCeiling],e);return h(this._labels.range_whole_home,{range:s})}_rangeNote(){return this._rangeAsColumn()?this._labels.range_note:this._labels.range_note_rollover}},ft=class extends y{_extraSchema(){let e=S(this._hass);return[...He(ls,e),{name:"range",selector:{select:{mode:"dropdown",options:[{value:"auto",label:e.editor_range_auto},{value:"rollover",label:e.editor_range_rollover},{value:"column",label:e.editor_range_column}]}}},{name:"hide_columns",selector:{select:{multiple:!0,mode:"list",options:is.map(({key:t,label:s})=>({value:t,label:e[typeof s=="function"?"rate":s]}))}}}]}},za=()=>{w(ts,ft),g(es,_t,{name:"Home Energy Advisor: Devices",description:"Every tracked device over the selected period, ordered by what it cost."})};za();var we="household",pe=Object.freeze({source:0,household:1,floor:2,area:3,device:4}),cs=Object.freeze({cost:{field:"actualCost",sources:null},energy:{field:"energyUsed",sources:[{id:"grid",field:"energyFromGrid",variable:"--energy-grid-consumption-color",fallback:"#488fc2"},{id:"generation",field:"energyFromGeneration",variable:"--energy-solar-color",fallback:"#ff9800"},{id:"battery",field:"energyFromBattery",variable:"--energy-battery-out-color",fallback:"#4db6ac"}]}}),Ka=r=>{let e=he(r);return t=>t.untracked?de.fallback:e.get(t.key)??I[0]},Ya=({fallback:r})=>r,ps=(r,e,{metric:t="cost",colour:s=Ya,deviceColour:o=Ka(r),groupByFloor:a=!0,groupByArea:n=!0}={})=>{let{field:l,sources:i}=cs[t]??cs.cost,c=qa(r,l).filter(v=>v.value>0);if(c.length===0)return{nodes:[],links:[]};let d=c.reduce((v,_e)=>v+_e.value,0),m=Za(c,{groupByFloor:a,groupByArea:n}),_=Xa(c,e,o),f=Qa(i,r.filter(v=>v[l]>0),e,s);return{nodes:[...f,{id:we,label:e.household,value:d,index:pe.household},...m.nodes,..._.nodes],links:[...f.map(v=>({source:v.id,target:we,value:v.value})),...m.links,..._.links]}},qa=(r,e)=>{let t=new Map(r.map(n=>[n.key,n])),s=new Map,o=[];for(let n of r){let l=Va(n,t);l?s.has(l.key)?s.get(l.key).push(n):s.set(l.key,[n]):o.push(n)}let a=n=>{let l=Math.max(n[e]??0,0),i=(s.get(n.key)??[]).map(a).filter(c=>c.value>0);return{device:n,own:l,inside:i,value:i.reduce((c,d)=>c+d.value,l)}};return o.map(a)},Va=(r,e)=>{let t=e.get(r.upstream);if(!t)return null;let s=new Set;for(let o=t;o;o=e.get(o.upstream)){if(o.key===r.key)return null;if(s.has(o.key))break;s.add(o.key)}return t},Za=(r,{groupByFloor:e,groupByArea:t})=>{let s=new Map,o=new Map,a=[];return r.forEach(({device:n,value:l})=>{let i=e&&n.floorId?ds(s,n.floorId,n.floorName):null,c=t&&n.areaId?ds(o,n.areaId,n.areaName):null;i&&(i.value+=l),c&&(c.value+=l,c.floorId??=i?.id??null),a.push({source:Ja(c,i),target:V(n),value:l})}),{nodes:[...us(s,"floor_",pe.floor),...us(o,"area_",pe.area)],links:[...en(s,o),...a]}},Xa=(r,e,t)=>{let s=pe.device+ms(r),o=[],a=[],n=(l,i)=>{let{device:c,own:d,inside:m,value:_}=l,f=m.length>0;if(o.push({id:V(c),label:c.name,value:_,index:f?pe.device+i:s,color:t(c),...hs(c)}),!!f&&(m.forEach(v=>{a.push({source:V(c),target:V(v.device),value:v.value}),n(v,i+1)}),d>0)){let v=nt(c,e);o.push({id:V(v),label:v.name,value:d,index:s,color:t(c),...hs(c)}),a.push({source:V(c),target:V(v),value:d})}};return r.forEach(l=>n(l,0)),{nodes:o,links:a}},ms=r=>r.reduce((e,t)=>t.inside.length>0?Math.max(e,1+ms(t.inside)):e,0),V=r=>`device_${r.key}`,Qa=(r,e,t,s)=>(r??[]).map(o=>({id:`source_${o.id}`,label:t[o.id],value:e.reduce((a,n)=>a+(n[o.field]??0),0),index:pe.source,color:s(o)})).filter(o=>o.value>0),ds=(r,e,t)=>(r.has(e)||r.set(e,{id:e,name:t||e,value:0}),r.get(e)),Ja=(r,e)=>r?`area_${r.id}`:e?`floor_${e.id}`:we,hs=r=>{let e=r.statistics?.actual_cost;return e?{entityId:e}:{}},us=(r,e,t)=>[...r.values()].map(s=>({id:`${e}${s.id}`,label:s.name,value:s.value,index:t})),en=(r,e)=>[...[...r.values()].map(t=>({source:we,target:`floor_${t.id}`,value:t.value})),...[...e.values()].map(t=>({source:t.floorId?`floor_${t.floorId}`:we,target:`area_${t.id}`,value:t.value}))];var _s="hea-distribution-card",fs=`${_s}-editor`,xe={cost:{titleKey:"title_distribution",emptyKey:"no_cost_in_period",format:u},energy:{titleKey:"title_distribution_energy",emptyKey:"no_energy_in_period",format:b}},tn="400px",rn=88,sn=240,on=["auto","horizontal","vertical"],gt=Object.freeze({group_by_floor:!0,group_by_area:!0}),yt=class extends T{static titleKey="title_distribution";static chartTag="ha-sankey-chart";static bearingCard={type:"energy-sankey"};static narrowQuery=M;static cardStyle=`
    ha-sankey-chart { display: block; min-height: 240px; }
  `;static getConfigElement(){return document.createElement(fs)}_isEmpty(){return this._layout().nodes.length===0}_verticalHeight({nodes:e}){let t=new Set(e.map(s=>s.index)).size;return`${Math.max(sn,t*rn)}px`}_metric(){return xe[this._config?.metric]?this._config.metric:"cost"}_titleKey(){return xe[this._metric()].titleKey}_emptyKey(){return xe[this._metric()].emptyKey}_layout(){let e=he(x(this._hass));return ps(this._result?.devices??[],this._labels,{metric:this._metric(),groupByFloor:this._config?.group_by_floor??gt.group_by_floor,groupByArea:this._config?.group_by_area??gt.group_by_area,colour:t=>this._colour(t),deviceColour:t=>t.untracked?this._colour(de):e.get(t.key)??I[0]})}_chartMarkup(){return"<ha-sankey-chart></ha-sankey-chart>"}_draw(e){e.data=this._layout(),e.vertical=this._isVertical(),e.style.height=this._isVertical()?this._verticalHeight(e.data):tn;let t=this._chartLocale(),{format:s}=xe[this._metric()];e.valueFormatter=o=>s(o,t),this.toggleAttribute("data-vertical",e.vertical)}_isVertical(){let e=this._config?.layout;return e==="vertical"?!0:e==="horizontal"?!1:this._isNarrow()}},bt=class extends y{_extraSchema(){return[{name:"metric",selector:{select:{mode:"dropdown",options:Object.keys(xe)}}},{name:"layout",selector:{select:{mode:"dropdown",options:on}}},{name:"group_by_floor",selector:{boolean:{}}},{name:"group_by_area",selector:{boolean:{}}}]}setConfig(e){super.setConfig({...gt,...e})}},an=()=>{w(fs,bt),g(_s,yt,{name:"Home Energy Advisor: Cost distribution",description:"Where the period's cost went, by floor, room, circuit and device."})};an();var gs="hea-filter-card",ys=`${gs}-editor`,nn=[{kind:"area",label:"filter_rooms",id:"areaId",name:"areaName"},{kind:"floor",label:"filter_floors",id:"floorId",name:"floorName"}],Z=({kind:r,id:e})=>`${r}:${e??""}`,ln=r=>{let[e,t]=[r.slice(0,r.indexOf(":")),r.slice(r.indexOf(":")+1)];return{kind:e,id:t===""?null:t}},vt=class extends HTMLElement{constructor(){super(),this.attachShadow({mode:"open"})}setConfig(e){this._config=e,this._render()}set hass(e){this._hass=e,E(e).then(()=>this._renderIfChanged()),this._renderIfChanged()}getCardSize(){return 1}static getConfigElement(){return document.createElement(ys)}connectedCallback(){this._render(),this._unfilter??=Se(this._config?.collection_key,()=>this._renderIfChanged())}_signature(){return JSON.stringify([this._allDevices().map(e=>[e.key,e.name,e.areaId,e.areaName,e.floorId,e.floorName,e.labels]),Z(fe(this._config?.collection_key)),this._labels.filter_rooms])}_renderIfChanged(){this._signature()!==this._drawn&&this._render()}disconnectedCallback(){this._unfilter?.(),this._unfilter=null}get _labels(){return S(this._hass)}_devices(){return x(this._hass).filter(e=>!e.untracked)}_allDevices(){return x(this._hass)}_optionsFor({kind:e,id:t,name:s},o){let a=new Map,n=!1;for(let i of o)i[t]?a.set(i[t],i[s]??i[t]):n=!0;let l=[...a.entries()].map(([i,c])=>({value:Z({kind:e,id:i}),text:c})).sort((i,c)=>i.text.localeCompare(c.text));return n&&l.push({value:Z({kind:e,id:null}),text:this._labels.filter_unfiled}),l}_labelOptions(e){let t=Bt(this._hass);return[...new Set(e.flatMap(o=>o.labels??[]))].map(o=>({value:Z({kind:"label",id:o}),text:t[o]??o})).sort((o,a)=>o.text.localeCompare(a.text))}_deviceOptions(){return this._allDevices().map(e=>({value:Z({kind:"device",id:e.key}),text:e.name})).sort((e,t)=>e.text.localeCompare(t.text))}_groups(){let e=this._devices(),t=nn.map(o=>({label:this._labels[o.label],options:this._optionsFor(o,e)})),s=this._labelOptions(e);return s.length&&t.push({label:this._labels.filter_labels,options:s}),t.push({label:this._labels.filter_devices,options:this._deviceOptions()}),t.filter(o=>o.options.length>0)}_render(){let e=this._labels,t=this._devices();this._drawn=this._signature();let s=t.length?this._control(e):`<p class="message">${e.no_devices}</p>`;this.shadowRoot.innerHTML=`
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
    `;let o=this.shadowRoot.querySelector("select");o&&(o.value=Z(fe(this._config?.collection_key)),o.addEventListener("change",()=>zt(this._config?.collection_key,ln(o.value))))}_control(e){let t=this._groups().map(s=>`<optgroup label="${p(s.label)}">${s.options.map(o=>`<option value="${p(o.value)}">${p(o.text)}</option>`).join("")}</optgroup>`).join("");return`<div class="body">
      <span class="label">${e.title_filter}</span>
      <select>
        <option value="${Z({kind:"all",id:null})}">${p(e.filter_everything)}</option>
        ${t}
      </select>
    </div>`}},wt=class extends y{},cn=()=>{w(ys,wt),g(gs,vt,{name:"Home Energy Advisor: Filter",description:"Narrow every Home Energy Advisor card on the page to a room, a floor, a label or one device."})};cn();var bs="hea-installation-card",vs=`${bs}-editor`,dn=[{key:"generationSaved",label:"generation_saved"},{key:"batterySaved",label:"battery_saved"},{key:"exportsEarned",label:"exports_earned"}],xt=class extends ${static titleKey="title_installation";static cardStyle=`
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
  `;static getConfigElement(){return document.createElement(vs)}getCardSize(){return 4}async _fetch(){if(!this._hass||!this._period)return;let e=++this._request;await E(this._hass);let t=J(this._hass);if(!Ie(this._hass,t)){this._state="empty",this._render();return}try{let s={...Er(t,x(this._hass)),exportsEarned:await this._exportStatistics()},o=await this._hass.callWS({type:"recorder/statistics_during_period",start_time:this._period.start.toISOString(),end_time:this._period.end.toISOString(),statistic_ids:Sr(s),period:F(this._period),types:["change"]});if(e!==this._request)return;this._earned=Ar(o,s,this._period),this._state="ready"}catch(s){if(e!==this._request)return;this._state="error",console.error(`${this.localName}: could not load statistics`,s)}this._render()}async _exportStatistics(){try{let[e,t]=await Promise.all([this._hass.callWS({type:"energy/get_prefs"}),this._hass.callWS({type:"energy/info"})]);return $r(e,t)}catch{return[]}}_content(e){return this._state==="empty"?`<p class="message">${this._labels.no_installation}</p>`:super._content(e)}_body(e){let t=this._earned;return`
      <div class="parts">
        ${dn.filter(({key:o})=>t?.[o]!==void 0).map(({key:o,label:a})=>this._line("part",o,this._labels[a],e)).join("")}
        ${this._line("total","total",this._labels.total,e)}
      </div>
      <div class="hint">${this._labels.installation_note}</div>`}_line(e,t,s,o){let a=this._earned?.[t],n=k(a,o);return`
      <div class="${e}">
        <span class="label">${s}</span>
        <span class="value${n?` ${n}`:""}" data-figure="${t}">${u(a,o)}</span>
      </div>`}},kt=class extends y{},hn=()=>{w(vs,kt),g(bs,xt,{name:"Home Energy Advisor: What your installation earned",description:"What your generation, battery and exports earned over the selected period, for the whole home."})};hn();var un="hea-payback-card",pn="home_energy_advisor/payback",W={spent:{id:"spent",name:"payback_spent",...Te},recovered:{id:"recovered",name:"payback_recovered",...j}},R=r=>new Date(`${r}T00:00`),Ge=r=>r.map(([e,t])=>[R(e).getTime(),t]),$s=1440*60*1e3,ws=365.25*$s,mn=3,xs="today",Et="meeting",ks=r=>`${r.id}_ahead`,Es={paid_back:"payback_paid_back",projected:"payback_projected"},_n={not_on_course:"payback_not_on_course",too_soon:"payback_too_soon",unpriced:"payback_unpriced_year"},fn={no_plan:"payback_no_plan",no_data:"payback_no_data",not_priced:"payback_not_priced"},$t=class extends T{static titleKey="title_payback";static cardStyle=`${T.cardStyle}
    .lead { margin-bottom: var(--hea-space-l); }
    .lead .what, .lead .after, .share .of { color: var(--secondary-text-color); }
    .lead .answer {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      column-gap: var(--hea-space-m);
    }
    .lead .when { font-size: 2em; font-weight: 500; line-height: 1.25; }
    .bar {
      height: 8px;
      margin: var(--hea-space-m) 0 var(--hea-space-s);
      border-radius: 4px;
      overflow: hidden;
      background: color-mix(in srgb, var(${j.variable}, ${j.fallback}) 20%, transparent);
    }
    .bar > div {
      height: 100%;
      border-radius: 4px;
      background: var(${j.variable}, ${j.fallback});
    }
    .share {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      column-gap: var(--hea-space-m);
      font-size: 0.9em;
    }
    .share .of { margin-left: auto; }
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
    .outlook { margin: var(--hea-space-s) 0 0; }
    .notes {
      margin: var(--hea-space-m) 0 0;
      padding-left: var(--hea-space-l);
      color: var(--secondary-text-color);
      font-size: 0.85em;
    }
    ha-chart-base { margin-top: var(--hea-space-m); }
  `;getCardSize(){return 10}async _fetch(){if(!this._hass||this._asked)return;this._asked=!0;let e=++this._request;await E(this._hass);try{let t=await this._hass.callWS({type:pn});if(e!==this._request)return;this._payback=t,this._state=t?.start?"ready":"empty"}catch(t){if(e!==this._request)return;this._state="error",console.error(`${this.localName}: could not work out payback`,t)}this._render()}_content(e){return this._state==="empty"?`<p class="message">${this._labels.payback_none}</p>`:super._content(e)}_caption(){return""}_isEmpty(){return!this._payback?.spent_line?.length}_body(e){if(!this._payback)return"";let t=this._money(e);return`
      ${this._lead(t)}
      ${this._figures(t)}
      ${this._estimate()}
      ${this._noteList(this._unpricedNotes(t))}
      ${super._body(e)}`}_money(e){return{...e,currency:this._payback?.currency??e.currency}}_lead(e){let{spent:t,recovered:s,outlook:o,payback_day:a}=this._payback;if(t<=0)return"";let n=this._labels,l=s/t,i=P(Math.floor(l*100)/100,e),c=!!(a&&Es[o]),d=c?h(n.payback_share,{share:i}):"",m=Math.min(100,Math.max(0,l*100)),_=h(n.payback_of,{recovered:u(s,e),spent:u(t,e)});return`
      <div class="lead">
        ${c?this._dated(e):this._undated(i,e)}
        <div class="bar" aria-hidden="true"><div style="width: ${m}%"></div></div>
        <div class="share">
          <span>${p(d)}</span>
          <span class="of">${p(_)}</span>
        </div>
      </div>`}_dated(e){let{start:t,outlook:s,payback_day:o}=this._payback,a=R(o),n=qt((a-R(t))/ws,e);return`
      <div class="what">${p(this._labels[Es[s]])}</div>
      ${this._answer(ze(a,e),h(this._labels.payback_after,{years:n}))}`}_undated(e,t){let s=this._whyUndated(t),o=this._answer(e,this._labels.payback_so_far);return s?`${o}<p class="outlook">${p(s)}</p>`:o}_answer(e,t){return`
      <div class="answer">
        <span class="when">${p(e)}</span>
        <span class="after">${p(t)}</span>
      </div>`}_whyUndated(e){let{outlook:t,projection_from:s}=this._payback;return h(this._labels[_n[t]]??"",{day:s?D(R(s),e):""})}_figures(e){let t=this._payback,s=this._labels,o=t.spent-t.recovered,a=[["saved",s.payback_saved,t.saved],...t.typed_day?[["typed",h(s.payback_typed,{day:D(R(t.typed_day),e)}),t.typed]]:[],...t.rebates_paid?[["rebates_paid",s.payback_rebates,t.rebates_paid]]:[]],n=t.plan_current?s.payback_against_current:h(s.payback_against,{plan:t.plan}),l=t.plan?`<div class="hint">${p(n)}</div>`:"";return`
      <div class="figures">
        ${this._line("line","spent",s.payback_spent,t.spent,e)}
        ${this._line("line","recovered",s.payback_recovered,t.recovered,e)}
        ${a.map(([i,c,d])=>this._line("line part",i,c,d,e)).join("")}
        ${this._line(`line remaining${o<0?" gain":""}`,"remaining",o<0?s.payback_beyond:s.payback_to_recover,Math.abs(o),e)}
      </div>
      ${l}`}_line(e,t,s,o,a){return`
      <div class="${e}">
        <span class="label">${p(s)}</span>
        <span class="value" data-figure="${t}">${u(o,a)}</span>
      </div>`}_estimate(){return this._payback.outlook!=="projected"?"":`<div class="hint">${p(this._labels.payback_estimate)}</div>`}_unpricedNotes(e){let t=new Map;for(let s of this._payback.unpriced??[]){let o=t.get(s.why);t.set(s.why,{first:o?.first??s.first_day,last:s.last_day})}return[...t.entries()].map(([s,{first:o,last:a}])=>h(this._labels[fn[s]]??this._labels.payback_not_priced,{period:L({start:R(o),end:R(a)},e)}))}_noteList(e){return e.length?'<ul class="notes">'+e.map(s=>"<li>"+p(s)+"</li>").join("")+"</ul>":""}_chartMarkup(){return'<ha-chart-base chart-type="line"></ha-chart-base>'}_series(){let e=this._payback,t=new Date;t.setHours(0,0,0,0);let s=R(e.start).getTime(),o=Ge(e.recovered_line),a=o.length&&o[0][0]<=s?[]:[[s,0]];return[this._lineSeries(W.spent,Ge(e.spent_line),t),this._lineSeries(W.recovered,[...a,...o],t),...this._aheadSeries()]}_aheadSeries(){let e=Ge(this._payback.projected_line??[]);if(!e.length)return[];let{spent:t}=this._payback,[s]=e[0],[o]=e.at(-1);return[this._dashedSeries(W.spent,[[s,t],[o,t]]),this._dashedSeries(W.recovered,e),this._todaySeries(s,o),this._meetingSeries(o)]}_dashedSeries(e,t){return{id:ks(e),name:this._labels[e.name],type:"line",symbol:"none",lineStyle:{width:2,type:"dashed"},itemStyle:{color:this._colour(e)},data:t}}_todaySeries(e,t){let{spent:s}=this._payback,o=R(this._payback.start).getTime(),a=this._colour({variable:"--secondary-text-color",fallback:"#727272"}),n=(e-o)/(t-o)>.6,l={show:!0,formatter:this._labels.payback_today,position:n?"left":"right",offset:n?[0,-10]:[0,0],color:a,fontSize:12};return{id:xs,name:this._labels.payback_today,type:"line",symbol:"circle",symbolSize:1,silent:!0,lineStyle:{width:1,type:"dotted",color:a},itemStyle:{color:a},data:[{value:[e,0],...n?{label:l}:{}},n?{value:[e,s]}:{value:[e,s*1.1],label:l}]}}_meetingSeries(e){return{id:Et,name:this._labels.payback_projected,type:"line",symbol:"circle",symbolSize:11,silent:!0,itemStyle:{color:this._colour(W.recovered)},data:[{value:[e,this._payback.spent],label:{show:!0,formatter:ze(new Date(e),this._chartLocale(),"short"),position:"top",align:"right",distance:8,color:this._colour({variable:"--primary-text-color",fallback:"#212121"}),fontSize:12,fontWeight:500}}]}}_lineSeries(e,t,s){let o=t.at(-1),a=Math.max(s.getTime(),o[0]);return{id:e.id,name:this._labels[e.name],type:"line",step:"end",symbol:"none",lineStyle:{width:2},itemStyle:{color:this._colour(e)},data:[...t,[a,o[1]]]}}_timeAxis({language:e}){let t=R(this._payback.start).getTime(),s=Ge(this._payback.projected_line??[]),o=s.length?s.at(-1)[0]:Date.now(),a=o-t>mn*ws,n=(l,i)=>new Intl.DateTimeFormat(e,i).format(l);return{type:"time",min:t,max:o+(o-t)*.03,...a?{minInterval:365*$s}:{},axisLabel:{hideOverlap:!0,rich:{year:{fontWeight:"bold"}},formatter:l=>{let i=new Date(l);return i.getDate()!==1?n(i,{month:"short",day:"numeric"}):i.getMonth()!==0?n(i,{month:"short"}):`{year|${i.getFullYear()}}`}}}}_options(e){let t=this._money(e);return{xAxis:this._timeAxis(e),grid:{top:15,bottom:0,left:1,right:1,containLabel:!0},yAxis:{type:"value",name:z(t),nameGap:2,nameTextStyle:{align:"left"},splitNumber:5,splitLine:{show:!0},axisLabel:{formatter:s=>U(s,t),hideOverlap:!0}},tooltip:{trigger:"axis",formatter:s=>this._tooltipFor(s,t)},legend:{show:!0,type:"custom",data:[W.spent,W.recovered].map(s=>({id:s.id,secondaryIds:[ks(s),...s===W.recovered?[Et]:[]],name:this._labels[s.name],itemStyle:{color:this._colour(s)}}))}}}_tooltipFor(e,t){let s=new Map;for(let n of Array.isArray(e)?e:[e])n.seriesId===xs||n.seriesId===Et||s.set(n.seriesName,n);if(!s.size)return;let o=[...s.values()],a=document.createElement("div");a.append(ce(D(new Date(o[0].value[0]),t)));for(let n of o)a.append(De(n.color,n.seriesName,u(n.value[1],t)));return a}},gn=()=>{g(un,$t,{name:"Home Energy Advisor: Payback",description:"What your installation cost, against what it has recovered, and when it pays for itself."})};gn();var Cs="hea-plans-card",Ds=`${Cs}-editor`,yn="home_energy_advisor/compare_plans",bn=[{key:"energy",label:"plans_energy",group:"pay"},{key:"daily",label:"plans_daily",figure:"daily_charges",group:"pay"},{key:"demand",label:"plans_demand",figure:"demand_charges",group:"pay"},{key:"export",label:"plans_export",figure:"export_credit",group:"earn"}],vn=[{key:"pay",label:"plans_you_pay"},{key:"earn",label:"plans_you_earn"}],wn=r=>"demand_charges"in r||!!r.demand_charge_missing,Q=r=>!!(r.incomplete||r.no_price),xn=r=>!r.follows_prices&&!!(r.rates?.import_market||r.rates?.export_market),Ss="grid",kn=(r,e)=>Q(r)||Q(e)?(Q(r)?1:0)-(Q(e)?1:0):r.total-e.total,At=class extends ${static titleKey="title_plans";static narrowQuery=M;static cardStyle=`${ve}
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
  `;static getConfigElement(){return document.createElement(Ds)}getCardSize(){return 5}async _fetch(){if(!this._hass||!this._period)return;let e=++this._request;await E(this._hass);try{let t=await this._hass.callWS({type:yn,start_time:this._period.start.toISOString(),end_time:this._period.end.toISOString()});if(e!==this._request)return;this._compared=t,this._state=t?.plans?.length?"ready":"empty"}catch(t){if(e!==this._request)return;this._state="error",console.error(`${this.localName}: could not compare the plans`,t)}this._render()}_content(e){return this._state==="empty"?`<p class="message">${this._labels.no_plans}</p>`:super._content(e)}_body(e){if(!this._compared?.plans)return"";let t=[...this._compared.plans].sort(kn),s=t.filter(f=>!Q(f)),o=s.find(f=>f.current),a=o?.daily_charge_missing?void 0:o,n=s.length>1?s[0]:void 0,l=!this._isNarrow();this._gridOnly=ie(this._hass);let i=t.some(wn),c=l?bn.filter(f=>(!this._gridOnly||f.group!=="earn")&&(i||f.key!=="demand")):[],d=l&&t.some(f=>"without_installation"in f),m=[this._compared.hours===0?this._labels.plans_no_readings:"",this._currentNote(o),o?.history_from?.length?h(this._labels.plans_current_history_from,{plans:N(new Intl.ListFormat(e.language,{type:"conjunction"}).format(o.history_from))}):"",this._labels.plans_note,this._archivedNote(),s.some(f=>f.breakdown)?this._labels.plans_open:"",l?"":this._breakdownHidden(i),s.some(xn)?this._resolution(e):"",d&&i?this._labels.plans_demand_note:"",this._installationHint(t)].filter(Boolean),_={current:a,cheapest:n,parts:c,without:d};return`
      ${this._flows(e)}
      ${this._installation(e)}
      ${this._leftOut(e)}
      <div class="scroll">
        <table class="plans">
          <thead>${this._head(_)}</thead>
          ${t.map(f=>this._plan(f,_,e)).join("")}
        </table>
      </div>
      ${m.map(As).join("")}`}_head({parts:e,without:t}){let s=(i,c="")=>`<th${me(c)}>${i}</th>`,o=[s(this._labels.plans_total,"rule"),...t?[s(this._labels.plans_without,"rule without")]:[],s(this._labels.plans_vs_current)],a=[s(this._labels.plans_plan),...e.map((i,c)=>s(this._labels[i.label],this._partClasses(e,c))),...o].join("");if(!e.length)return`<tr>${a}</tr>`;let n=vn.map(i=>{let c=e.filter(m=>m.group===i.key).length;return c?`<th class="${i.key==="earn"?"rule earn":"rule"}" colspan="${c}">${this._labels[i.label]}</th>`:""}).join(""),l=t?`<th class="rule"></th><th class="rule without">${this._labels.plans_without_group}</th><th></th>`:`<th colspan="${o.length}" class="rule"></th>`;return`<tr class="groups"><th></th>${n}${l}</tr>
      <tr>${a}</tr>`}_without(e,t){if(!("without_installation"in e))return'<td class="rule"></td>';let s=u(e.without_installation,t),o=k(e.without_installation,t)?"loss":"",a=e.without_installation-e.total,n=u(Math.abs(a),t),l=k(a,t),i=l==="loss"?h(this._labels.plans_costs_more,{amount:n}):h(this._labels.plans_saves,{amount:n}),c=["saves",l].filter(Boolean).join(" ");return`<td class="${["rule",o].filter(Boolean).join(" ")}" data-figure="without:${e.id}">${s}<div class="${c}">${i}</div></td>`}_partClasses(e,t){let s=e[t];return[t===0||e[t-1].group!==s.group?"rule":"",s.group==="earn"?"earn":""].filter(Boolean).join(" ")}_currentNote(e){return e?e.daily_charge_missing?this._labels.plans_current_daily_missing:"":this._labels.plans_no_current}_breakdownHidden(e){let t=this._gridOnly?"plans_breakdown_hidden_import":"plans_breakdown_hidden";return this._labels[e?`${t}_demand`:t]}_flows(e){if(!this._compared.hours)return"";let t=this._gridOnly?"plans_flows_import":"plans_flows",s=this._compared.left_out?.length?`${t}_compared`:t,o=this._labels[s];return`<div class="flows">${h(o,{imported:b(this._compared.imported_kwh,e),exported:b(this._compared.exported_kwh,e)})}</div>`}_installation(e){let t=this._compared.installation;if(!t||!("saved"in t))return"";let s=i=>Math.round(i*100),o=(s(t.without_installation)-s(t.paid))/100,n=k(o,e)==="loss"?"plans_installation_cost_more":"plans_installation_saved";return`<div class="installation">${h(this._labels[t.current?`${n}_current`:n],{saved:u(Math.abs(o),e),plan:N(t.plan),without:u(t.without_installation,e),paid:u(t.paid,e)})}</div>`}_installationHint(e){return e.some(s=>"without_installation"in s)&&!this._compared.installation?this._labels.plans_installation_hint:""}_leftOut(e){let t=this._compared.left_out??[];if(!t.length||!this._compared.hours)return"";let s=new Map;for(let a of t){let n=a.kwh!==void 0,l=`${n?"impossible":"missing"}:${a.source}`,i=s.get(l)??{source:a.source,impossible:n,whens:[]};i.whens.push(this._stretch(a,e)),s.set(l,i)}let o=new Map;for(let{source:a,impossible:n,whens:l}of s.values()){let i=l.join(", "),c=n?`impossible:${a}`:`missing:${i}`,d=o.get(c)??{when:i,impossible:n,sources:[]};d.sources.push(a),o.set(c,d)}return[...o.values()].map(a=>`<div class="flows left-out" data-source="${N(a.sources.join(" "))}">${this._leftOutWording(a,e)}</div>`).join("")}_leftOutWording({when:e,impossible:t,sources:s},o){if(t)return h(this._labels.plans_left_out_impossible,{when:e,sensor:this._sensor(s[0])});if(s.length>1){let a=s.map(i=>i===Ss?this._labels.plans_your_grid_meters:this._sensor(i)),n=this._labels.plans_left_out_many,l=new Intl.ListFormat(o,{type:"conjunction"}).format(a);return/(^|[.!?]\s+)\{sources\}/.test(n)&&(l=l.charAt(0).toLocaleUpperCase(o)+l.slice(1)),h(n,{when:e,sources:l})}return s[0]===Ss?h(this._labels.plans_left_out_meters,{when:e}):h(this._labels.plans_left_out_price,{when:e,sensor:this._sensor(s[0])})}_stretch(e,t){let s=new Date(e.from),o=new Date(e.to),a=D(s,t)===D(o,t),n={from:Ae(s,t),to:a?ge(o,t):Ae(o,t)};return e.kwh===void 0?h(this._labels.plans_stretch,n):h(this._labels.plans_stretch_kwh,{...n,kwh:b(e.kwh,t)})}_sensor(e){let t=this._hass?.states?.[e]?.attributes?.friendly_name,s=N(e);return t&&t!==e?`${N(t)} (${s})`:s}_plan(e,{current:t,cheapest:s,parts:o,without:a},n){let l=this._opened.has(e.id),i=this._name(e,s,l,n),c=1+o.length+2+(a?1:0);if(Q(e)){let v=e.follows_prices?"plans_no_price_current":"plans_no_price",_e=e.no_price?h(this._labels[v],{sensors:(e.no_price_entities??[]).map(Us=>this._sensor(Us)).join(", ")}):this._labels.plans_incomplete;return`<tbody data-plan="${e.id}"><tr>${i}
        <td class="incomplete rule" colspan="${c-1}">${_e}</td></tr></tbody>`}let d=o.map((v,_e)=>this._part(e,v,n,this._partClasses(o,_e))).join(""),m=t&&e!==t?this._difference(e,t,n):"<td></td>",_=this._exportNotes(e,n).trim(),f=l&&e.breakdown?`<tr class="bill-row"><td colspan="${c}">${this._bill(e,n)}</td></tr>`:"";return`<tbody data-plan="${e.id}">
      <tr class="figures">${i}${d}${this._total(e,n)}${a?this._without(e,n):""}${m}</tr>
      ${_?`<tr class="note"><td colspan="${c}">${_}</td></tr>`:""}
      ${f}
    </tbody>`}_name(e,t,s,o){let a=this._beenOn(e,o),n=[e.current?["current",this._labels.plans_your_plan]:void 0,a?["been-on",a]:void 0,e===t?["cheapest",this._labels.plans_cheapest]:void 0].filter(Boolean).map(([i,c])=>`<span class="tag ${i}">${c}</span>`).join("");return`<th>${e.breakdown&&!Q(e)?`<button class="open" type="button" aria-expanded="${s}">${N(e.name)}</button>`:N(e.name)}${An(n)}</th>`}_beenOn(e,t){let s=e.been_on??[];if(!s.length)return"";let o=En(t),a=c=>N($n(c,t)),n=s.find(c=>(!c.from||c.from<=o)&&(!c.until||c.until>=o));if(n)return n.from?h(this._labels.plans_since,{date:a(n.from)}):this._labels.plans_on_now;let l=s.filter(c=>c.from&&c.from>o).map(c=>c.from).sort()[0];if(l)return h(this._labels.plans_from,{date:a(l)});let i=s.map(c=>c.until).filter(Boolean).sort().at(-1);return i?h(this._labels.plans_until,{date:a(i)}):""}_archivedNote(){let e=this._compared.archived??0;if(!e)return"";let t=e===1?this._labels.plans_archived_one:this._labels.plans_archived_many;return h(t,{count:String(e)})}get _opened(){return this._openPlans??=new Set,this._openPlans}_afterRender(){this._listening||(this._listening=!0,this.shadowRoot.addEventListener("click",e=>{let s=e.target.closest?.("tr.figures")?.closest("tbody[data-plan]")?.dataset.plan;s&&(this._opened.has(s)?this._opened.delete(s):this._opened.add(s),this._render())}))}_bill(e,t){let{daily:s,demand:o}=e.breakdown,a=new Intl.NumberFormat(t.language,{maximumFractionDigits:2}),n=(d,m,_)=>X(t,{name:m,rate:h(this._labels.plans_per_day,{amount:u(d.rate,t)}),used:h(d.days===1?this._labels.plans_day:this._labels.plans_days,{days:a.format(d.days)}),amount:d.amount,side:Ts(d.amount),key:_}),l=[n(s,this._labels.plans_daily,"daily"),...o?[n(o,this._labels.plans_demand,"demand")]:[],...this._importLines(e,t),...this._gridOnly?[]:this._exportLines(e,t),X(t,{name:this._labels.plans_total,money:Os("bill-total",e.total,this._labels,t),classes:"total"})],i=["",this._labels.plans_rate,this._labels.plans_used,this._labels.plans_amount].map(d=>`<th>${d}</th>`).join(""),c=e.breakdown.average_import_rate===null?"":As(this._labels.plans_average_note);return`<table class="bill"><thead><tr>${i}</tr></thead><tbody>${l.join("")}</tbody></table>${c}`}_rate(e,t){return`${ae(e,t)} ${oe(t)}`}_averageOf({kwh:e,amount:t},s){return e?h(this._labels.plans_average,{rate:this._rate(t/e,s)}):""}_importLines(e,t){let{imports:s}=e.breakdown,o=this._averageVerdict(e,t),a=this._labels[e.follows_prices?"plans_your_prices":"plans_market_price"],n=s.map((i,c)=>X(t,{name:i.rate===null?a:i.name||this._labels.plans_unnamed_price,rate:i.rate===null?this._averageOf(i,t):this._rate(i.rate,t),used:b(i.kwh,t),amount:i.amount,side:"loss",key:"import-"+c})),l=o?.colour?"box-shadow: inset 4px 0 0 "+o.colour.edge:"";return n.push(X(t,{name:this._labels.plans_energy,rate:this._average(e,t,"bill-average",o),used:b(St(s,"kwh"),t),amount:e.energy,side:"loss",key:"energy",classes:"subtotal",style:l})),n}_exportLines(e,t){let{exports:s}=e.breakdown,o=s.map((n,l)=>X(t,{name:this._exportName(n,e),rate:n.rate===null?this._averageOf(n,t):this._rate(n.rate,t),used:b(n.kwh,t),amount:-n.amount,side:"gain",key:"export-"+l}));s.length>1&&o.push(X(t,{name:this._labels.plans_export,used:b(St(s,"kwh"),t),amount:-St(s,"amount"),side:"gain",key:"export",classes:"subtotal"}));let a=(e.export_unpaid??0)+(e.export_carried??0);return a>0&&o.push(X(t,{name:this._labels.plans_capped,amount:a,side:"loss",key:"capped"})),o}_exportName(e,t){return e.rate===null?this._labels[t.follows_prices?"plans_your_export_price":"plans_market_price"]:e.name?e.name:e.beyond_allowance?this._labels.plans_export_beyond:this._labels.plans_export_rate}_average(e,t,s,o=this._averageVerdict(e,t)){if(!o)return"";let a=o.colour?` style="color: ${o.colour.text}"`:"";return`<span class="average" data-figure="${s}"${a} title="${N(o.title)}">${o.text}</span>`}_averageVerdict(e,t){let s=e.breakdown,o=s?.average_import_rate;if(o==null)return;let a=m=>this._rate(m,t),n=s.cheapest_import_rate,l=s.dearest_import_rate,i=l-n,c=i>0?lt((l-o)/i,{dark:le(this)}):void 0,d=e.rates?.import_market?this._labels.plans_average_title_market:this._labels.plans_average_title;return{colour:c,text:h(this._labels.plans_average,{rate:a(o).replace(" ","\xA0")}),title:h(d,{average:a(o),cheapest:a(n),dearest:a(l)})}}_exportNotes(e,t){return[["unpaid",e.export_unpaid,this._labels.plans_export_unpaid],["carried",e.export_carried,this._labels.plans_export_carried]].filter(([,s])=>s>0).map(([s,o,a])=>`<div class="difference" data-figure="export-${s}:${e.id}">${h(a,{amount:u(o,t)})}</div>`).join("")}_resolution(e){let t=this._compared.five_minute_from;if(!t)return this._labels.plans_market_hourly;let s=new Date(t);return s<=this._period.start?this._labels.plans_market_five_minutes:h(this._labels.plans_market_from,{date:Ae(s,e)})}_total(e,t){return Os(`total:${e.id}`,e.total,this._labels,t,"total rule")}_part(e,{key:t,figure:s=t,group:o},a,n=""){if(t==="daily"&&e.daily_charge_missing)return`<td${me(n)} data-figure="${t}:${e.id}">${this._labels.plans_daily_missing}</td>`;if(t==="demand"&&!(s in e)){let _=e.demand_charge_missing?this._labels.plans_demand_missing:"";return`<td${me(n)} data-figure="${t}:${e.id}">${_}</td>`}let l=o==="earn"?"gain":Ts(e[s]);if(t!=="energy"||!e.breakdown)return Ot(`${t}:${e.id}`,e[s],a,{classes:n,side:l});let i=k(e[s],a)?l:"",c=[n,i].filter(Boolean).join(" "),d=this._average(e,a,"average:"+e.id),m=d?"<div>"+d+"</div>":"";return`<td${me(c)} data-figure="${t}:${e.id}">${u(e[s],a)}${m}</td>`}_difference(e,t,s){let o=t.total-e.total,a=k(o,s);if(!a)return`<td class="difference" data-figure="difference:${e.id}">${this._labels.plans_same_short}</td>`;let n=this._labels[a==="gain"?"plans_cheaper":"plans_dearer"],l=h(n,{amount:u(Math.abs(o),s)});return`<td class="difference ${a}" data-figure="difference:${e.id}">${l}</td>`}},As=r=>`<div class="hint">${r}</div>`,Ts=r=>r<0?"gain":"loss",En=r=>new Intl.DateTimeFormat("en-CA",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:r.timeZone}).format(new Date),$n=(r,e)=>new Intl.DateTimeFormat(e.language,{day:"numeric",month:"short",timeZone:"UTC"}).format(new Date(`${r}T12:00:00Z`)),St=(r,e)=>r.reduce((t,s)=>t+s[e],0),Sn=r=>r?` style="${r}"`:"",X=(r,{name:e,rate:t="",used:s="",amount:o,side:a,money:n,key:l,classes:i="",style:c=""})=>{let d=n??Ot("bill-"+l,o,r,{side:a});return`<tr${me(i)}><th${Sn(c)}>${N(e)}</th><td>${t}</td><td>${s}</td>${d}</tr>`},me=r=>r?` class="${r}"`:"",Ot=(r,e,t,{classes:s="",side:o=""}={})=>{let a=k(e,t)?e:0,n=[s,a?o:""].filter(Boolean).join(" ");return`<td${me(n)} data-figure="${r}">${u(a,t)}</td>`},Os=(r,e,t,s,o="")=>{if(k(-e,s)!=="gain")return Ot(r,e,s,{classes:o,side:"loss"});let a=h(t.plans_in_credit,{amount:u(-e,s)});return`<td class="${[o,"gain"].filter(Boolean).join(" ")}" data-figure="${r}">${a}</td>`},An=r=>r?`<span class="tags">${r}</span>`:"",N=r=>String(r).replaceAll(/[&<>"']/g,e=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[e]),Tt=class extends y{},Tn=()=>{w(Ds,Tt),g(Cs,At,{name:"Home Energy Advisor: Compare tariff plans",description:"What each tariff plan you have entered would have cost over the selected period, for the whole home."})};Tn();var On="hea-bills-card",Cn="home_energy_advisor/check_bills",Dn="-",Ct=r=>new Date(`${r}T00:00`),Fs=(r,e)=>L({start:Ct(r.first_day),end:Ct(r.last_day)},e),Is=({figure:r,period:e})=>e==null?r:`${r}:${e}`,Fn={energy:"bills_energy",price:"bills_price",daily:"bills_daily",total:"bills_total",export_energy:"bills_export_energy",export_price:"bills_export_price",export_credit:"bills_export_credit"},In=(r,{language:e,currency:t})=>new Intl.NumberFormat(e,{...t?{style:"currency",currency:t}:{},minimumFractionDigits:2,maximumFractionDigits:4}).format(r),Rn=(r,{language:e})=>new Intl.NumberFormat(e,{style:"percent",signDisplay:"exceptZero",minimumFractionDigits:1,maximumFractionDigits:1}).format(r),Nn={no_current_plan:"bills_no_current_plan",no_price:"bills_no_price",no_daily_charge:"bills_no_daily_charge"},Dt=class extends ${static titleKey="title_bills";static cardStyle=`${ve}
    /* As wide as the figures, not the card, as the plans table is: with one
       bill, they sat a screen away from their labels (HEA-352). Never so narrow
       that the two figures a tap opens, to the left of theirs, are cut off. */
    .scroll { width: fit-content; min-width: min(24em, 100%); max-width: 100%; }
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
  `;getCardSize(){return 5}async _fetch(){if(!this._hass||this._asked)return;this._asked=!0;let e=++this._request;await E(this._hass);try{let t=await this._hass.callWS({type:Cn});if(e!==this._request)return;this._checked=t,this._state=t?.bills?.length?"ready":"empty"}catch(t){if(e!==this._request)return;this._state="error",console.error(`${this.localName}: could not check the bills`,t)}this._render()}_content(e){return this._state==="empty"?`<p class="message">${this._labels.bills_none}</p>`:super._content(e)}_caption(){return""}_body(e){let t=this._checked?.bills??[];if(!t.length)return"";let s={...e,currency:this._checked.currency??e.currency},o=this._rows(t),a=t.flatMap(n=>this._notes(n,s));return`
      <div class="scroll">
        <table>
          <thead><tr><th></th>${t.map(n=>`<th>${p(Fs(n,e))}</th>`).join("")}</tr></thead>
          <tbody>${o.map(({key:n,name:l})=>`<tr><th scope="row">${p(l)}</th>${t.map(i=>this._cell(i,n,s)).join("")}</tr>`).join("")}</tbody>
        </table>
      </div>
      ${this._noteList(a)}
      <p class="tolerance">${this._labels.bills_tolerance}</p>`}_noteList(e){return e.length?'<ul class="notes">'+e.map(s=>"<li>"+s+"</li>").join("")+"</ul>":""}_rows(e){let t=new Map;for(let s of e)for(let o of s.figures){let a=Is(o);t.has(a)||t.set(a,{key:a,name:this._name(o)})}return[...t.values()]}_name({figure:e,period:t}){let s=this._labels;if(t==null)return s[Fn[e]]??e;let o=e==="price"?s.bills_period_price:s.bills_period_energy;return h(o,{period:t})}_cell(e,t,s){let o=e.figures.find(m=>Is(m)===t),a=`data-figure="${p(t)}" data-bill="${p(e.id)}"`;if(o?.difference==null)return`<td ${a}>${Dn}</td>`;let n=Rn(o.difference,s),l=h(this._labels.bills_both,{bill:this._value(o,o.bill,s),charged:this._value(o,o.charged,s)}),i=o.verdict!=="agrees",c=o.verdict==="hea_low"?this._labels.bills_low:this._labels.bills_high,d=n+": "+l+(i?". "+c:"");return`<td ${a}${i?' class="out"':""}><span class="reveal" tabindex="0" aria-label="${p(d)}"><span class="apart">${p(n)}</span>`+(i?'<span class="mark" aria-hidden="true">!</span>':"")+`<span class="revealed" aria-hidden="true">${p(l)}</span></span></td>`}_value({figure:e},t,s){switch(e){case"energy":case"export_energy":return b(t,s);case"price":case"export_price":return`${ae(t,s)} ${oe(s)}`;case"daily":return h(this._labels.bills_per_day,{amount:In(t,s)});default:return u(t,s)}}_notes(e,t){let s=this._labels,o=p(Fs(e,t)),a=[];e.unchecked&&a.push(h(s[Nn[e.unchecked]]??s.bills_no_current_plan,{bill:o,entities:p(e.no_price_entities.join(", "))}));for(let n of e.price_changes)a.push(h(s.bills_price_changed,{bill:o,period:p(n.period??s.bills_energy),day:p(D(Ct(n.day),t))}));return e.left_out.length&&a.push(h(s.bills_left_out,{bill:o})),a}},Ln=()=>{g(On,Dt,{name:"Home Energy Advisor: Bills",description:"Each bill you entered, checked against what was charged for its dates."})};Ln();var Ls="hea-self-sufficiency-card",Ms=`${Ls}-editor`,Rs=["energyUsed","energyFromGrid","energyFromGeneration","energyFromBattery","energyFromBatterySolar"],Mn={maximumFractionDigits:0},Ns=.005,Ft=class extends T{static titleKey="title_self_sufficiency";static chartTag="ha-gauge";static bearingCard={type:"energy-self-sufficiency-gauge"};static emptyKey="no_energy_in_period";static cardStyle=`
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
  `;static getConfigElement(){return document.createElement(Ms)}getCardSize(){return 4}_isEmpty(){return this._totals().energyUsed<=0}_totals(){return(this._result?.devices??[]).reduce((e,t)=>{for(let s of Rs)e[s]+=t[s];return e},Object.fromEntries(Rs.map(e=>[e,0])))}_shares(){let e=this._totals(),t=e.energyUsed,s=i=>e[i]/t,o=s("energyFromBatterySolar"),a=s("energyFromGeneration")+o,n=s("energyFromBattery")-o,l=s("energyFromGrid");return{generation:a,storedSolar:o,battery:n,grid:l,unaccounted:Math.max(0,1-a-n-l)}}_body(e){let t=super._body(e);return!this._chartReady||this._isEmpty()?t:`${t}${this._breakdown(e)}`}_gauges(){let e=this._shares(),t=this._totals().energyFromBattery>0;return[{key:"generation",label:this._labels.from_generation,note:e.storedSolar>Ns?this._labels.including_stored_solar:"",colour:"var(--energy-solar-color, #ff9800)"},t&&{key:"storedSolar",label:this._labels.of_which_stored_solar,colour:"var(--energy-solar-color, #ff9800)"},t&&{key:"battery",label:this._labels.from_battery_grid,colour:"var(--energy-battery-out-color, #4db6ac)"},{key:"grid",label:this._labels.from_grid,colour:"var(--energy-grid-consumption-color, #488fc2)"}].filter(Boolean).map(s=>({...s,value:e[s.key]}))}_chartMarkup(){let e=ee(this._hass),t=h(this._labels.energy_used_came_from,{energy:b(this._totals().energyUsed,e)}),s=this._gauges().map(({key:o,label:a,note:n,colour:l})=>`
        <div class="gauge">
          <ha-gauge data-gauge="${o}" style="--gauge-color: ${l}"></ha-gauge>
          <div class="headline">${a}</div>
          ${n?`<div class="headline">${n}</div>`:""}
        </div>`).join("");return`<div class="intro" data-figure="energy-used">${t}</div>
      <div class="gauges">${s}</div>`}_breakdown(e){let{unaccounted:t}=this._shares();return`${t>Ns?`<div class="share">${this._labels.unaccounted}
            <span class="value" data-share="unaccounted">${P(t,e)}</span></div>`:""}<div class="note">${this._labels.self_sufficiency_note}</div>`}_afterRender(){if(!this._chartReady||this._isEmpty())return;let e=Object.fromEntries(this._gauges().map(({key:t,value:s})=>[t,s]));for(let t of this.shadowRoot.querySelectorAll("ha-gauge"))t.hass=this._hass,t.min=0,t.max=100,t.value=e[t.dataset.gauge]*100,t.label="%",t.formatOptions=Mn,t.locale=this._hass?.locale}},It=class extends y{},Hn=()=>{w(Ms,It),g(Ls,Ft,{name:"Home Energy Advisor: Self-sufficiency",description:"What share of the selected period's energy came from the household's own generation."})};Hn();var Hs="hea-sources-card",Ps=`${Hs}-editor`,Pn=({energyFromGrid:r,energyUsed:e})=>e>0&&r>=0&&r<=e?r/e:void 0,Gn=[{field:"name",label:"device"},{field:"energyUsed",label:"energy",format:b},{field:"energyFromGrid",label:"grid",format:b},{field:"energyFromGeneration",label:"generation",format:b},{field:"energyFromBattery",label:"battery",format:b},{derive:Pn,label:"from_grid",format:P}],Gs={energy_used:{field:"energyUsed",label:"energy_used"},energy_from_grid:{field:"energyFromGrid",label:"from_grid"},energy_from_generation:{field:"energyFromGeneration",label:"from_generation"},energy_from_battery:{field:"energyFromBattery",label:"from_battery"}},Rt=class extends q{static titleKey="title_sources";static columns=Gn;static sorts=Gs;static defaultSort="energy_used";static getConfigElement(){return document.createElement(Ps)}},Nt=class extends y{_extraSchema(){return He(Gs,S(this._hass))}},jn=()=>{w(Ps,Nt),g(Hs,Rt,{name:"Home Energy Advisor: Energy sources",description:"Grid, generation and battery behind each device's energy over the period."})};jn();var Bs="hea-totals-card",Ws=`${Bs}-editor`,js=[{key:"actualCost",label:"paid"},{key:"costAtGridPrice",label:"would_have_paid"},{key:"costSavings",label:"saved"}],Lt=class extends ${static titleKey="title_totals";static cardStyle=`${Oe}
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
  `;static getConfigElement(){return document.createElement(Ws)}getCardSize(){return 3}_body(e){let t=this._result?.totals;return`<div class="figures">${(this._result?.gridOnly?js.slice(0,1):js).map(({key:a,label:n})=>{let l=t?.[a],i=a==="costSavings"?k(l,e):"",c=i?` ${i}`:"";return`
        <div class="figure">
          <span class="label">${Ce(n)}${this._labels[n]}</span>
          <span class="value${c}" data-figure="${a}">${u(l,e)}</span>
          ${this._comparedTo(a,l,e)}
        </div>`}).join("")}</div>`}_comparedTo(e,t,s){let o=this._result?.totals?.before?.[e];if(!Number.isFinite(o)||!Number.isFinite(t))return"";let a=re(e,t-o,s);return`<span class="${a?`compare ${a}`:"compare"}" data-compare="${e}">${h(this._labels.compared,{change:te(t-o,s),before:u(o,s)})}</span>`}},Mt=class extends y{},Bn=()=>{w(Ws,Mt),g(Bs,Lt,{name:"Home Energy Advisor: Totals",description:"What the selected period cost, what it would have cost at grid price, and the difference."})};Bn();
