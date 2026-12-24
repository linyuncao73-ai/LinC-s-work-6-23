import{G as l,g as d,T as t}from"./geminiClient-BYVTbNUy.js";import{g}from"./index-d_RMSljR.js";async function f(o,s){const n=new l({apiKey:g()}),a=`
    You are parsing a delivery broker's WhatsApp reply that assigns drivers to routes.

    CURRENT ROUTE TABLE (the only valid targets — every assignment you output
    MUST use one of these exact routeNum values as its base):
    ${s.map(e=>`${e.routeNum} (current driver ${e.driverId||"none"}, ${e.orderVolume} parcels, team ${e.driverGroup})`).join(`
`)}

    THE BROKER'S REPLY:
    ---
    ${o}
    ---

    Produce assignments: for each BASE route mentioned, the ordered list of
    {driverId, volume} segments the broker wants.

    HOW TO READ THE REPLY (brokers all write differently):
    - Route shorthand: "22-1" means the route in the table matching 33022-…-1
      (e.g. "33022-4-1"). "29-2" matches 33029-…-2. "33020 - 2" (with spaces)
      means 33020-…-2. Always resolve to an exact routeNum from the table.
    - SUFFIX FOLDING: entries like "29-2 #50", "29-2.1 #120", "29-2.2 #36"
      are ONE base route (33029-…-2) split into 3 ordered segments:
      [{50}, {120}, {36}]. The ".1"/".2" suffixes are cut parts, not separate
      table routes. Same for "33018-2" + "33018-2.1" etc.
    - Volume notations (all mean parcel count): "(190)", "#120", "[147]",
      "135pkges", "135 pkges", "(1 - 150)" = a range meaning 150 parcels.
    - "A(190) to B(100)": two segments — driver A keeps 190, driver B takes 100.
    - "Driver ID 19749: 33020 - 2 (1 - 150)": driver 19749, base 33020-…-2,
      volume 150.
    - "28715-33018-2. 135pkges": driver 28715 first, then route, then volume.
    - Driver + route with NO volume: volume = null (whole line, or the
      remainder of that base route).
    - A line like "• 15165 @ 06:00 AM (#33018-1) [Orleans E] [147]": driver
      15165, base route 33018-…-1, volume 147.
    - Ignore greetings, team names, dates, "Sum:" lines, and anything that
      isn't a driver-route assignment.

    Output every base route mentioned exactly once, with its segments in the
    order they appear in the reply.
  `,i=await d(n,{contents:a,config:{responseMimeType:"application/json",temperature:0,responseSchema:{type:t.OBJECT,properties:{assignments:{type:t.ARRAY,items:{type:t.OBJECT,properties:{routeNum:{type:t.STRING,description:"Exact base routeNum from the table, e.g. '33029-3-2'"},segments:{type:t.ARRAY,items:{type:t.OBJECT,properties:{driverId:{type:t.STRING,description:"Numeric driver ID"},volume:{type:t.NUMBER,description:"Parcel count for this segment; omit if not stated"}},required:["driverId"]}}},required:["routeNum","segments"]}}},required:["assignments"]}}}),m=JSON.parse(i.text||"{}"),u=new Set(s.map(e=>e.routeNum));return(m.assignments||[]).map(e=>({routeNum:String(e.routeNum||"").trim(),segments:(Array.isArray(e.segments)?e.segments:[]).map((r,p)=>({driverId:String(r.driverId||"").replace(/\D/g,""),volume:typeof r.volume=="number"&&r.volume>0?Math.round(r.volume):null,partIdx:p})).filter(r=>r.driverId!=="")})).filter(e=>u.has(e.routeNum)&&e.segments.length>0)}export{f as parseBrokerFeedback};
