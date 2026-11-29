import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type RateConFields = {
  brokerLoadNumber: string;
  brokerName: string;
  brokerMc: string;
  rate: number | null;
  miles: number | null;
};

/**
 * Reads a scanned rate confirmation (image) and pulls out the broker load
 * number, the rate and the miles. Returns blanks for anything it can't find.
 */
export const parseRateCon = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { dataUrl: string; mimeType?: string }) => {
    if (!input?.dataUrl?.startsWith("data:")) {
      throw new Error("Attach the rate confirmation first.");
    }
    const mime = input.mimeType || input.dataUrl.slice(5, input.dataUrl.indexOf(";"));
    if (!mime.startsWith("image/")) {
      throw new Error(
        "Reading works on a photo or scan image (JPG or PNG). Save the rate con as an image and attach it again.",
      );
    }
    return { dataUrl: input.dataUrl };
  })
  .handler(async ({ data }): Promise<RateConFields> => {
    const key = process.env["LOVABLE_API_KEY"];
    if (!key) throw new Error("Document reading is not available right now.");

    const res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Lovable-API-Key": key,
        "X-Lovable-AIG-SDK": "fetch",
      },
      body: JSON.stringify({
        model: "openai/gpt-6-astra",
        stream: true,
        store: false,
        reasoning: { effort: "low" },
        instructions:
          "You read freight rate confirmation sheets. Report only what is printed. Use an empty string or 0 when a field is not shown.",
        input: [
          {
            role: "user",
            content: [
              {
                type: "input_text",
                text: "Extract the broker load/order number, the broker or shipper company name, the broker MC number, the total rate paid to the carrier in dollars, and the total miles.",
              },
              { type: "input_image", image_url: data.dataUrl },
            ],
          },
        ],
        text: {
          format: {
            type: "json_schema",
            name: "rate_con_fields",
            strict: true,
            schema: {
              type: "object",
              properties: {
                brokerLoadNumber: { type: "string" },
                brokerName: { type: "string" },
                brokerMc: { type: "string" },
                rate: { type: "number" },
                miles: { type: "number" },
              },
              required: ["brokerLoadNumber", "brokerName", "brokerMc", "rate", "miles"],
              additionalProperties: false,
            },
          },
        },
      }),
    });

    if (res.status === 429) throw new Error("Too many reads right now — try again in a minute.");
    if (res.status === 402) throw new Error("Document reading credits are used up.");
    if (!res.ok) throw new Error("Could not read that document. Enter the fields by hand.");
    if (!res.body) throw new Error("Could not read that document. Enter the fields by hand.");

    // Read the streamed response and collect the answer text.
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let text = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          const evt = JSON.parse(payload) as { type?: string; delta?: string };
          if (evt.type === "response.output_text.delta" && typeof evt.delta === "string") {
            text += evt.delta;
          }
        } catch {
          // ignore keep-alive / non-JSON frames
        }
      }
    }

    let parsed: Partial<RateConFields> = {};
    try {
      parsed = JSON.parse(text.trim()) as Partial<RateConFields>;
    } catch {
      throw new Error("Nothing readable was found on that scan.");
    }

    const num = (v: unknown) => {
      const n = typeof v === "string" ? Number(v.replace(/[^0-9.]/g, "")) : Number(v);
      return Number.isFinite(n) && n > 0 ? n : null;
    };

    return {
      brokerLoadNumber: String(parsed.brokerLoadNumber ?? "").trim(),
      brokerName: String(parsed.brokerName ?? "").trim(),
      brokerMc: String(parsed.brokerMc ?? "").trim(),
      rate: num(parsed.rate),
      miles: num(parsed.miles),
    };
  });
