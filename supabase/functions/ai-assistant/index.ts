import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { messages, context } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY is not configured");
    }

    // Build context information from the provided data
    let contextInfo = "";
    
    if (context?.patients) {
      contextInfo += `\n\n## Patient Information\nYou have access to the following patients:\n`;
      context.patients.forEach((p: any) => {
        contextInfo += `- ${p.first_name} ${p.last_name} (Status: ${p.status || 'active'})\n`;
        if (p.medical_notes) contextInfo += `  Medical notes: ${p.medical_notes}\n`;
      });
    }
    
    if (context?.visits) {
      contextInfo += `\n\n## Upcoming Visits\n`;
      context.visits.forEach((v: any) => {
        contextInfo += `- ${v.title} scheduled for ${v.scheduled_at} (Status: ${v.status})\n`;
        if (v.client_name) contextInfo += `  Patient: ${v.client_name}\n`;
      });
    }
    
    if (context?.tasks) {
      contextInfo += `\n\n## Your Tasks\n`;
      context.tasks.forEach((t: any) => {
        contextInfo += `- ${t.title} (Priority: ${t.priority || 'medium'}, Status: ${t.status || 'open'})\n`;
        if (t.due_date) contextInfo += `  Due: ${t.due_date}\n`;
      });
    }
    
    if (context?.messages) {
      contextInfo += `\n\n## Recent Messages/Requests\n`;
      context.messages.forEach((m: any) => {
        contextInfo += `- ${m.content.substring(0, 100)}${m.content.length > 100 ? '...' : ''}\n`;
        if (m.is_resolved) contextInfo += `  (Resolved)\n`;
      });
    }

    const systemPrompt = `You are a helpful AI assistant for a healthcare coordination application. You help caregivers, doctors, and administrators manage patient care, schedules, tasks, and communication.

You have access to the user's current data context which includes their patients, upcoming visits, tasks, and recent messages. Use this information to answer their questions accurately and helpfully.

Guidelines:
- Be concise and professional
- When discussing patients, respect privacy but provide helpful information
- Help with scheduling, task prioritization, and care coordination
- If asked about something not in the provided context, let the user know you don't have that specific information
- Suggest actions the user could take when appropriate
${contextInfo}

Current date: ${new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}`;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: systemPrompt },
          ...messages,
        ],
        stream: true,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(JSON.stringify({ error: "Rate limit exceeded. Please try again in a moment." }), {
          status: 429,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (response.status === 402) {
        return new Response(JSON.stringify({ error: "AI usage limit reached. Please add credits to continue." }), {
          status: 402,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const errorText = await response.text();
      console.error("AI gateway error:", response.status, errorText);
      return new Response(JSON.stringify({ error: "Failed to get AI response" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(response.body, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream" },
    });
  } catch (error) {
    console.error("AI assistant error:", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
