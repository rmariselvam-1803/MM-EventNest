export interface TicketConfirmationEmailInput {
  recipientEmail: string;
  holderName: string;
  ticketCode: string;
  bookingId: string;
  concertTitle: string;
  artist: string;
  concertDate: string;
  concertTime: string;
  venue: string;
  city: string;
  seatIds: string[];
  zones: string[];
  totalPaid: number;
  paymentMethod: 'upi' | 'card';
  purchasedAt: string;
}

export interface EventBookingEmailInput {
  recipientEmail: string;
  customerName: string;
  bookingId: string;
  serviceTitle: string;
  planName: string;
  eventDate: string;
  venue: string;
  city: string;
  guestCount: number;
  totalAmount: number;
  advanceAmount: number;
}

export interface LoginNotificationEmailInput {
  recipientEmail: string;
  userName: string;
  loginTimestampIso: string;
  loginChannel?: string;
}

export interface CustomizationEmailInput {
  recipientEmail: string;
  customerName: string;
  requestId: string;
  categoryLabel: string;
  packageTitle: string;
  eventDate: string;
  location: string;
  notes?: string;
}

export interface RenderedEmailTemplate {
  subject: string;
  html: string;
  text: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInrPlain(amount: number): string {
  return `₹${Math.round(Number(amount) || 0).toLocaleString('en-IN')}`;
}

function wrapEmailShell(title: string, preheader: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#FAF8F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1E293B;">
  <span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</span>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#FAF8F5;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E9E4F5;box-shadow:0 12px 32px rgba(30,27,75,0.08);">
          <tr>
            <td style="background:linear-gradient(135deg,#1E1B4B 0%,#4C1D95 100%);padding:28px 32px;">
              <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#F5B841;font-weight:700;">
                MM EventNest · Celebrate Every Moment
              </div>
              <h1 style="margin:10px 0 0 0;font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:1.3;color:#FFFFFF;font-weight:700;">
                ${escapeHtml(title)}
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:30px 32px;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="background-color:#1E1B4B;padding:20px 32px;text-align:center;">
              <p style="margin:0;font-size:12px;color:#F5B841;font-weight:600;">
                MM EventNest Hospitality &amp; Live Events
              </p>
              <p style="margin:6px 0 0 0;font-size:11px;color:rgba(255,255,255,0.72);">
                Automated confirmation email · Please do not reply directly if using an automated sender.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function buildTicketConfirmationEmail(
  input: TicketConfirmationEmailInput
): RenderedEmailTemplate {
  const safeName = escapeHtml(input.holderName || 'Guest');
  const safeEmail = escapeHtml(input.recipientEmail);
  const safeCode = escapeHtml(input.ticketCode);
  const safeBookingId = escapeHtml(input.bookingId);
  const safeTitle = escapeHtml(input.concertTitle);
  const safeArtist = escapeHtml(input.artist);
  const safeDate = escapeHtml(input.concertDate);
  const safeTime = escapeHtml(input.concertTime);
  const safeVenue = escapeHtml(`${input.venue}, ${input.city}`);
  const safeSeats = escapeHtml(input.seatIds.join(', '));
  const safeZones = escapeHtml(input.zones.map((z) => z.toUpperCase()).join(', ') || 'STANDARD');
  const safeTotal = escapeHtml(formatInrPlain(input.totalPaid));
  const safeMethod = escapeHtml(input.paymentMethod.toUpperCase());

  const subject = `Ticket Booking Confirmed · ${input.concertTitle} (${input.ticketCode})`;

  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#1E293B;">
      Dear <strong>${safeName}</strong>,
    </p>
    <p style="margin:0 0 22px 0;font-size:14px;line-height:1.65;color:#475569;">
      Your concert ticket booking with <strong>MM EventNest</strong> is confirmed. Keep this email and your ticket code ready for express QR gate check-in at the venue.
    </p>

    <div style="background-color:#FAF8F5;border:2px dashed #4C1D95;border-radius:16px;padding:18px 20px;margin-bottom:22px;text-align:center;">
      <div style="font-size:11px;text-transform:uppercase;letter-spacing:1.5px;color:#64748B;font-weight:700;">
        Digital Gate Pass Code
      </div>
      <div style="margin-top:6px;font-family:'Courier New',monospace;font-size:24px;font-weight:800;letter-spacing:2px;color:#1E1B4B;">
        ${safeCode}
      </div>
      <div style="margin-top:4px;font-size:12px;color:#4C1D95;font-weight:600;">
        Booking Reference: ${safeBookingId}
      </div>
    </div>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-bottom:22px;">
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Concert</td>
        <td align="right" style="padding:10px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:700;color:#1E1B4B;">${safeTitle}</td>
      </tr>
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Artist</td>
        <td align="right" style="padding:10px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:600;color:#4C1D95;">${safeArtist}</td>
      </tr>
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Date &amp; Time</td>
        <td align="right" style="padding:10px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:600;color:#1E1B4B;">${safeDate} · ${safeTime}</td>
      </tr>
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Venue</td>
        <td align="right" style="padding:10px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:600;color:#1E1B4B;">${safeVenue}</td>
      </tr>
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Reserved Seats</td>
        <td align="right" style="padding:10px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:700;color:#4C1D95;">${safeSeats} (${safeZones})</td>
      </tr>
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Attendee Email</td>
        <td align="right" style="padding:10px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#1E1B4B;">${safeEmail}</td>
      </tr>
      <tr>
        <td style="padding:12px 0 4px 0;font-size:14px;font-weight:700;color:#1E1B4B;">Total Paid (${safeMethod})</td>
        <td align="right" style="padding:12px 0 4px 0;font-size:18px;font-weight:800;color:#16A34A;">${safeTotal}</td>
      </tr>
    </table>

    <p style="margin:0;font-size:13px;line-height:1.6;color:#64748B;">
      You can also inspect and download your QR pass anytime from <strong>Concerts &rarr; My Tickets</strong> on MM EventNest.
    </p>`;

  const html = wrapEmailShell(
    'Concert Ticket Booking Confirmed',
    `Your seats (${input.seatIds.join(', ')}) for ${input.concertTitle} are confirmed. Pass ${input.ticketCode}.`,
    bodyHtml
  );

  const text = [
    `MM EventNest - Concert Ticket Booking Confirmed`,
    ``,
    `Dear ${input.holderName || 'Guest'},`,
    `Your concert tickets are confirmed.`,
    ``,
    `Ticket Code: ${input.ticketCode}`,
    `Booking ID: ${input.bookingId}`,
    `Concert: ${input.concertTitle} (${input.artist})`,
    `Date & Time: ${input.concertDate} at ${input.concertTime}`,
    `Venue: ${input.venue}, ${input.city}`,
    `Seats: ${input.seatIds.join(', ')} (${input.zones.join(', ').toUpperCase()})`,
    `Total Paid: ${formatInrPlain(input.totalPaid)} via ${input.paymentMethod.toUpperCase()}`,
    `Attendee Email: ${input.recipientEmail}`,
    ``,
    `Present Ticket Code ${input.ticketCode} at the venue gate.`,
  ].join('\n');

  return { subject, html, text };
}

export function buildEventBookingConfirmationEmail(
  input: EventBookingEmailInput
): RenderedEmailTemplate {
  const safeName = escapeHtml(input.customerName || 'Guest');
  const safeBookingId = escapeHtml(input.bookingId);
  const safeService = escapeHtml(input.serviceTitle);
  const safePlan = escapeHtml(input.planName);
  const safeDate = escapeHtml(input.eventDate);
  const safeLocation = escapeHtml(`${input.venue}, ${input.city}`);

  const subject = `Event Booking Received · ${input.serviceTitle} (${input.bookingId})`;

  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#1E293B;">
      Dear <strong>${safeName}</strong>,
    </p>
    <p style="margin:0 0 20px 0;font-size:14px;line-height:1.65;color:#475569;">
      Thank you for reserving with <strong>MM EventNest</strong>. Your booking request details have been recorded and can also be scanned using reference <strong>${safeBookingId}</strong>.
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-bottom:20px;">
      <tr>
        <td style="padding:9px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Booking ID</td>
        <td align="right" style="padding:9px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:700;color:#4C1D95;">${safeBookingId}</td>
      </tr>
      <tr>
        <td style="padding:9px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Service &amp; Package</td>
        <td align="right" style="padding:9px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:700;color:#1E1B4B;">${safeService} (${safePlan})</td>
      </tr>
      <tr>
        <td style="padding:9px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Event Date</td>
        <td align="right" style="padding:9px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:600;color:#1E1B4B;">${safeDate}</td>
      </tr>
      <tr>
        <td style="padding:9px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Venue &amp; City</td>
        <td align="right" style="padding:9px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:600;color:#1E1B4B;">${safeLocation}</td>
      </tr>
      <tr>
        <td style="padding:9px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Guests / Travellers</td>
        <td align="right" style="padding:9px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:600;color:#1E1B4B;">${input.guestCount}</td>
      </tr>
      <tr>
        <td style="padding:9px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Total Value</td>
        <td align="right" style="padding:9px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:700;color:#1E1B4B;">${escapeHtml(formatInrPlain(input.totalAmount))}</td>
      </tr>
      <tr>
        <td style="padding:11px 0 4px 0;font-size:14px;font-weight:700;color:#1E1B4B;">30% Advance Amount</td>
        <td align="right" style="padding:11px 0 4px 0;font-size:16px;font-weight:800;color:#16A34A;">${escapeHtml(formatInrPlain(input.advanceAmount))}</td>
      </tr>
    </table>`;

  const html = wrapEmailShell(
    'Event Booking Confirmation',
    `Reservation ${input.bookingId} received for ${input.serviceTitle}.`,
    bodyHtml
  );

  const text = [
    `MM EventNest - Event Booking Confirmation`,
    ``,
    `Dear ${input.customerName || 'Guest'},`,
    `Booking ID: ${input.bookingId}`,
    `Service: ${input.serviceTitle} (${input.planName})`,
    `Date: ${input.eventDate}`,
    `Location: ${input.venue}, ${input.city}`,
    `Guests: ${input.guestCount}`,
    `Total Package: ${formatInrPlain(input.totalAmount)}`,
    `30% Advance: ${formatInrPlain(input.advanceAmount)}`,
  ].join('\n');

  return { subject, html, text };
}

export function buildLoginSuccessEmail(
  input: LoginNotificationEmailInput
): RenderedEmailTemplate {
  const safeName = escapeHtml(input.userName || 'Guest');
  const safeEmail = escapeHtml(input.recipientEmail);
  const formattedTime = (() => {
    try {
      return new Date(input.loginTimestampIso).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Kolkata',
      });
    } catch {
      return input.loginTimestampIso;
    }
  })();

  const channelLabel = escapeHtml(input.loginChannel || 'Account Sign-In');
  const subject = 'MM EventNest · Login Successful Notification';

  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#1E293B;">
      Hello <strong>${safeName}</strong>,
    </p>
    <p style="margin:0 0 20px 0;font-size:14px;line-height:1.65;color:#475569;">
      Your MM EventNest account was just signed in successfully.
    </p>
    <div style="background-color:#FAF8F5;border-radius:16px;border:1px solid #EDE9FE;padding:18px 20px;margin-bottom:20px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">
        <tr>
          <td style="padding:6px 0;font-size:13px;color:#64748B;">Account Email</td>
          <td align="right" style="padding:6px 0;font-size:13px;font-weight:700;color:#1E1B4B;">${safeEmail}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;font-size:13px;color:#64748B;">Activity</td>
          <td align="right" style="padding:6px 0;font-size:13px;font-weight:600;color:#1E1B4B;">${channelLabel}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;font-size:13px;color:#64748B;">Sign-In Time (IST)</td>
          <td align="right" style="padding:6px 0;font-size:13px;font-weight:600;color:#4C1D95;">${escapeHtml(formattedTime)}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;font-size:13px;color:#64748B;">Status</td>
          <td align="right" style="padding:6px 0;font-size:13px;font-weight:700;color:#16A34A;">Verified Session</td>
        </tr>
      </table>
    </div>
    <p style="margin:0;font-size:13px;line-height:1.6;color:#64748B;">
      If this was you, no further action is needed. If you did not authorize this sign-in, please contact our concierge team immediately.
    </p>`;

  const html = wrapEmailShell(
    'Login Successful',
    `New sign-in detected for your MM EventNest account (${input.recipientEmail}).`,
    bodyHtml
  );

  const text = [
    `MM EventNest - Login Successful`,
    ``,
    `Hello ${input.userName || 'Guest'},`,
    `Your MM EventNest account (${input.recipientEmail}) was just signed in successfully (${input.loginChannel || 'Account Sign-In'}).`,
    `Sign-In Time (IST): ${formattedTime}`,
    ``,
    `If this wasn't you, please contact EventNest support immediately.`,
  ].join('\n');

  return { subject, html, text };
}

export function buildCustomizationConfirmationEmail(
  input: CustomizationEmailInput
): RenderedEmailTemplate {
  const safeName = escapeHtml(input.customerName || 'Guest');
  const safeReqId = escapeHtml(input.requestId);
  const safeCategory = escapeHtml(input.categoryLabel);
  const safePkg = escapeHtml(input.packageTitle);
  const safeDate = escapeHtml(input.eventDate);
  const safeLoc = escapeHtml(input.location);
  const safeNotes = input.notes ? escapeHtml(input.notes) : '';

  const subject = `Custom Booking Request Confirmed · ${input.categoryLabel} (${input.requestId})`;
  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#1E293B;">
      Dear <strong>${safeName}</strong>,
    </p>
    <p style="margin:0 0 20px 0;font-size:14px;line-height:1.65;color:#475569;">
      Your customized booking request has been registered with MM EventNest. Our concierge team will follow up promptly with your tailored schedule and quotation.
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#FAF8F5;border-radius:16px;border:1px solid #EDE9FE;padding:18px 20px;">
      <tr>
        <td style="padding:7px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Request Reference</td>
        <td align="right" style="padding:7px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:700;color:#4C1D95;">${safeReqId}</td>
      </tr>
      <tr>
        <td style="padding:7px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Category</td>
        <td align="right" style="padding:7px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:600;color:#1E1B4B;">${safeCategory}</td>
      </tr>
      <tr>
        <td style="padding:7px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Selection</td>
        <td align="right" style="padding:7px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:600;color:#1E1B4B;">${safePkg}</td>
      </tr>
      <tr>
        <td style="padding:7px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Preferred Date</td>
        <td align="right" style="padding:7px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:600;color:#1E1B4B;">${safeDate}</td>
      </tr>
      <tr>
        <td style="padding:7px 0;font-size:13px;color:#64748B;">Destination / Venue</td>
        <td align="right" style="padding:7px 0;font-size:13px;font-weight:600;color:#1E1B4B;">${safeLoc}</td>
      </tr>
      ${safeNotes ? `<tr><td colspan="2" style="padding-top:10px;font-size:12px;color:#475569;"><strong>Notes:</strong> ${safeNotes}</td></tr>` : ''}
    </table>`;

  const html = wrapEmailShell(
    'Custom Booking Request Received',
    `Request ${input.requestId} for ${input.categoryLabel} recorded.`,
    bodyHtml
  );

  const text = [
    `MM EventNest - Custom Booking Request Received`,
    ``,
    `Dear ${input.customerName || 'Guest'},`,
    `Reference: ${input.requestId}`,
    `Service / Destination: ${input.categoryLabel} (${input.packageTitle})`,
    `Date: ${input.eventDate}`,
    `Location: ${input.location}`,
    input.notes ? `Notes: ${input.notes}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return { subject, html, text };
}
