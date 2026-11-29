// Use Vercel's country header without sending the visitor's location to the app.
const optInCountries = new Set(
  "AT BE BG HR CY CZ DE DK EE ES FI FR GR HU IE IT LT LU LV MT NL PL PT RO SE SI SK IS LI NO GB CH".split(" "),
);

export default {
  fetch(request) {
    const country = request.headers.get("x-vercel-ip-country") ?? "";
    let mode = "cookieless";
    if (request.headers.get("sec-gpc") === "1") mode = "off";
    else if (/^[A-Z]{2}$/.test(country) && country !== "XX" && !optInCountries.has(country)) mode = "full";
    return Response.json({ mode }, { headers: { "Cache-Control": "private, no-store" } });
  },
};
