// US monthly list prices before tax, entered by hand. To record a price change,
// append [date, price] to that plan's history.
const C="https://claude.com/pricing", O="https://chatgpt.com/pricing",
G="https://gemini.google/us/subscriptions/", P="https://www.perplexity.ai/pro";
const p=(service,name,price,url)=>({id:(service+"-"+name).toLowerCase().replace(/\W+/g,"-"),service,name,url,history:[["2026-12-23",price]]});
export const PLANS=[
 p("Claude","Pro",20,C),p("Claude","Max",100,C),p("Claude","Ultra",200,C),
 p("ChatGPT","Go",8,O),p("ChatGPT","Plus",20,O),p("ChatGPT","Pro 100",100,O),p("ChatGPT","Pro 200",200,O),p("ChatGPT","Pro 500",500,O),
 p("Google AI","Plus",4.99,G),p("Google AI","Pro",19.99,G),
 p("Perplexity","Pro",20,P),p("Perplexity","Max",200,P)
];
