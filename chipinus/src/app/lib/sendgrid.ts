import sgMail from "@sendgrid/mail";

const apiKey = process.env.SENDGRID_API_KEY ?? "";

if (apiKey) {
  sgMail.setApiKey(apiKey);
}

export const sendEmail = async (message: {
  to: string;
  from: string;
  subject: string;
  text: string;
  html: string;
  attachments?: {
    content: string;
    filename: string;
    type: string;
    disposition: "attachment";
  }[];
}) => {
  if (!apiKey) {
    throw new Error("SendGrid API key not configured");
  }

  await sgMail.send(message);
};
