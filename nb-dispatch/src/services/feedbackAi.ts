import { GoogleGenAI, Type, GenerateContentResponse } from "@google/genai";
import { getApiKey } from "./apiKey";
import type { CandidateRoute, FeedbackOp, FeedbackSegment } from "./feedbackParser";
import { generateWithRetry } from "./geminiClient";

/**
 * Parses a broker's free-form WhatsApp reply into structured assignments.
 * Every broker writes differently; the prompt teaches the model the real
 * styles seen in the field and forces every output onto a candidate route.
 */
export async function parseBrokerFeedback(
  text: string,
  candidateRoutes: CandidateRoute[]
): Promise<FeedbackOp[]> {
  const ai = new GoogleGenAI({ apiKey: getApiKey() });

  const routeList = candidateRoutes
    .map(r => `${r.routeNum} (current driver ${r.driverId || 'none'}, ${r.orderVolume} parcels, team ${r.driverGroup})`)
    .join('\n');

  const prompt = `
    You are parsing a delivery broker's WhatsApp reply that assigns drivers to routes.

    CURRENT ROUTE TABLE (the only valid targets — every assignment you output
    MUST use one of these exact routeNum values as its base):
    ${routeList}

    THE BROKER'S REPLY:
    ---
    ${text}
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
  `;

  const response: GenerateContentResponse = await generateWithRetry(ai, {
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      temperature: 0,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          assignments: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                routeNum: { type: Type.STRING, description: "Exact base routeNum from the table, e.g. '33029-3-2'" },
                segments: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      driverId: { type: Type.STRING, description: "Numeric driver ID" },
                      volume:   { type: Type.NUMBER, description: "Parcel count for this segment; omit if not stated" }
                    },
                    required: ["driverId"]
                  }
                }
              },
              required: ["routeNum", "segments"]
            }
          }
        },
        required: ["assignments"]
      }
    }
  });

  const raw = JSON.parse(response.text || "{}");
  const validRouteNums = new Set(candidateRoutes.map(r => r.routeNum));

  const ops: FeedbackOp[] = (raw.assignments || [])
    .map((a: any) => ({
      routeNum: String(a.routeNum || '').trim(),
      segments: (Array.isArray(a.segments) ? a.segments : [])
        .map((s: any, i: number) => ({
          driverId: String(s.driverId || '').replace(/\D/g, ''),
          volume: typeof s.volume === 'number' && s.volume > 0 ? Math.round(s.volume) : null,
          partIdx: i,
        }))
        .filter((s: FeedbackSegment) => s.driverId !== ''),
    }))
    .filter((op: FeedbackOp) => validRouteNums.has(op.routeNum) && op.segments.length > 0);

  return ops;
}
