import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { Resend } from "https://esm.sh/resend@2.0.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface EmailRequest {
  doctorEmail: string;
  patientName: string;
  patientId: string;
  threadId: string;
  messageContent: string;
  messageId: string;
  senderName: string;
}

const handler = async (req: Request): Promise<Response> => {
  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { doctorEmail, patientName, patientId, threadId, messageContent, messageId, senderName }: EmailRequest = await req.json();

    console.log("Sending email to doctor:", doctorEmail, "for patient:", patientName);

    // Validate required fields
    if (!doctorEmail || !patientName || !messageContent) {
      throw new Error("Missing required fields: doctorEmail, patientName, or messageContent");
    }

    // Generate unique reply-to address for tracking
    const replyToAddress = `patient-${patientId}-thread-${threadId}@inbound.santex.lovable.app`;

    const emailHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Patient Message - SanTex</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f4f5; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f4f4f5;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="background-color: #ffffff; border-radius: 12px; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">
          <!-- Header with Logo -->
          <tr>
            <td style="padding: 32px 40px; background: linear-gradient(135deg, #0ea5e9 0%, #0284c7 100%); border-radius: 12px 12px 0 0;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <h1 style="margin: 0; color: #ffffff; font-size: 24px; font-weight: 700;">SanTex</h1>
                    <p style="margin: 4px 0 0 0; color: rgba(255, 255, 255, 0.9); font-size: 14px;">Patient Communication</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          
          <!-- Patient Info Banner -->
          <tr>
            <td style="padding: 24px 40px; background-color: #f0f9ff; border-bottom: 1px solid #e0f2fe;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <p style="margin: 0 0 4px 0; color: #0369a1; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; font-weight: 600;">Patient Information</p>
                    <h2 style="margin: 0; color: #0c4a6e; font-size: 20px; font-weight: 600;">${patientName}</h2>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          
          <!-- Message Content -->
          <tr>
            <td style="padding: 32px 40px;">
              <p style="margin: 0 0 8px 0; color: #6b7280; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px;">Message from ${senderName}</p>
              <div style="padding: 20px; background-color: #f9fafb; border-radius: 8px; border-left: 4px solid #0ea5e9;">
                <p style="margin: 0; color: #374151; font-size: 16px; line-height: 1.6; white-space: pre-wrap;">${messageContent}</p>
              </div>
            </td>
          </tr>
          
          <!-- Reply Instructions -->
          <tr>
            <td style="padding: 0 40px 32px 40px;">
              <div style="padding: 16px 20px; background-color: #fef3c7; border-radius: 8px; border: 1px solid #fcd34d;">
                <p style="margin: 0; color: #92400e; font-size: 14px;">
                  <strong>Reply directly</strong> to this email to respond. Your reply will appear in the SanTex chat thread.
                </p>
              </div>
            </td>
          </tr>
          
          <!-- Footer -->
          <tr>
            <td style="padding: 24px 40px; background-color: #f9fafb; border-radius: 0 0 12px 12px; border-top: 1px solid #e5e7eb;">
              <p style="margin: 0; color: #9ca3af; font-size: 12px; text-align: center;">
                This is an automated message from SanTex Healthcare Platform.<br>
                Please do not share this email as it contains patient information.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `;

    const emailResponse = await resend.emails.send({
      from: "SanTex <notifications@resend.dev>",
      to: [doctorEmail],
      subject: `Patient Message: ${patientName}`,
      html: emailHtml,
      reply_to: replyToAddress,
      headers: {
        "X-SanTex-Thread-Id": threadId,
        "X-SanTex-Patient-Id": patientId,
        "X-SanTex-Message-Id": messageId,
      },
    });

    console.log("Email sent successfully:", emailResponse);

    // Update message with email metadata
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    await supabase
      .from("messages")
      .update({
        email_metadata: {
          sent_at: new Date().toISOString(),
          resend_id: emailResponse.data?.id,
          sent_to: doctorEmail,
        },
      })
      .eq("id", messageId);

    return new Response(JSON.stringify({ success: true, emailId: emailResponse.data?.id }), {
      status: 200,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  } catch (error: any) {
    console.error("Error in send-patient-email function:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      }
    );
  }
};

serve(handler);
