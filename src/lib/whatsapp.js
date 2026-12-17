/**
 * Hybrid WhatsApp helper for monthly fee reminders.
 * - Uses Meta WhatsApp Cloud API when WHATSAPP_ACCESS_TOKEN & WHATSAPP_PHONE_NUMBER_ID are set.
 * - Falls back to free wa.me Click-to-Chat links otherwise (or if the Cloud API call fails).
 */

export function isWhatsAppCloudConfigured() {
    return Boolean(
        process.env.WHATSAPP_ACCESS_TOKEN?.trim() &&
        process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()
    );
}

/**
 * Normalizes a phone number into digits-only E.164 format without leading '+'.
 * Defaults 10-digit Indian numbers to country code '91' (override via WHATSAPP_DEFAULT_COUNTRY_CODE).
 */
export function normalizeWhatsAppNumber(rawPhone, defaultCountryCode) {
    if (!rawPhone) return null;
    const countryCode = String(
        defaultCountryCode || process.env.WHATSAPP_DEFAULT_COUNTRY_CODE || '91'
    ).replace(/\D/g, '');

    let digits = String(rawPhone).replace(/\D/g, '');
    if (!digits) return null;

    // Strip leading international '00' prefix
    if (digits.startsWith('00')) {
        digits = digits.slice(2);
    }

    // Handle 11-digit local numbers starting with 0 (e.g., 09876543210)
    if (digits.length === 11 && digits.startsWith('0')) {
        digits = digits.slice(1);
    }

    // Prepend default country code for 10-digit local numbers
    if (digits.length === 10 && countryCode) {
        digits = `${countryCode}${digits}`;
    }

    if (digits.length < 10 || digits.length > 15) {
        return null;
    }

    return digits;
}

export function formatMonthLabel(monthStr) {
    if (!monthStr || !/^\d{4}-\d{2}$/.test(monthStr)) return monthStr || 'this month';
    const [year, month] = monthStr.split('-').map(Number);
    const d = new Date(Date.UTC(year, month - 1, 1));
    return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function buildFeeReminderMessage({
    studentName,
    parentName,
    monthLabel,
    dueAmount,
    academyName,
    isPartial = false
}) {
    const greeting = parentName ? `Hello ${parentName},` : 'Hello,';
    const fromPart = academyName ? ` from ${academyName}` : '';
    const amountPart =
        Number(dueAmount) > 0
            ? ` of ₹${Number(dueAmount).toLocaleString('en-IN')}`
            : '';
    const feeType = isPartial ? 'remaining monthly fee' : 'monthly fee';

    return `${greeting} this is a gentle reminder${fromPart} to please pay the ${monthLabel} ${feeType}${amountPart} for ${studentName}. Thank you!`;
}

export function buildWhatsAppLink(normalizedPhone, message) {
    return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`;
}

/**
 * Attempts to send via Meta WhatsApp Cloud API if configured, otherwise returns wa.me link.
 */
export async function sendWhatsAppFeeReminder({
    to,
    studentName,
    parentName = '',
    month,
    dueAmount = 0,
    academyName = '',
    isPartial = false
}) {
    const normalized = normalizeWhatsAppNumber(to);
    if (!normalized) {
        return {
            ok: false,
            code: 'INVALID_PHONE',
            error: 'Invalid WhatsApp phone number. Please enter a valid 10-digit number (with or without country code).'
        };
    }

    const monthLabel = formatMonthLabel(month);
    const message = buildFeeReminderMessage({
        studentName,
        parentName,
        monthLabel,
        dueAmount,
        academyName,
        isPartial
    });
    const waMeUrl = buildWhatsAppLink(normalized, message);

    if (!isWhatsAppCloudConfigured()) {
        return {
            ok: true,
            sent: false,
            mode: 'wa_me',
            to: normalized,
            message,
            waMeUrl
        };
    }

    const apiVersion = process.env.WHATSAPP_API_VERSION?.trim() || 'v21.0';
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID.trim();
    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN.trim();
    const templateName = process.env.WHATSAPP_FEE_TEMPLATE_NAME?.trim();
    const templateLang = process.env.WHATSAPP_FEE_TEMPLATE_LANG?.trim() || 'en';

    const endpoint = `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`;

    let payload;
    if (templateName) {
        // Meta-approved template: expects 3 body variables -> {{1}} studentName, {{2}} monthLabel, {{3}} amount
        const formattedAmount =
            Number(dueAmount) > 0
                ? `₹${Number(dueAmount).toLocaleString('en-IN')}`
                : 'the due amount';

        payload = {
            messaging_product: 'whatsapp',
            to: normalized,
            type: 'template',
            template: {
                name: templateName,
                language: { code: templateLang },
                components: [
                    {
                        type: 'body',
                        parameters: [
                            { type: 'text', text: String(studentName) },
                            { type: 'text', text: String(monthLabel) },
                            { type: 'text', text: String(formattedAmount) }
                        ]
                    }
                ]
            }
        };
    } else {
        payload = {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: normalized,
            type: 'text',
            text: {
                preview_url: false,
                body: message
            }
        };
    }

    try {
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
            const apiErr = data?.error?.message || `WhatsApp Cloud API returned ${response.status}`;
            console.error('WhatsApp Cloud API error:', data);
            return {
                ok: true,
                sent: false,
                mode: 'wa_me_fallback',
                error: apiErr,
                to: normalized,
                message,
                waMeUrl
            };
        }

        return {
            ok: true,
            sent: true,
            mode: 'cloud_api',
            messageId: data?.messages?.[0]?.id || null,
            to: normalized,
            message,
            waMeUrl
        };
    } catch (err) {
        console.error('WhatsApp Cloud API request failed:', err);
        return {
            ok: true,
            sent: false,
            mode: 'wa_me_fallback',
            error: err.message || 'Network error calling WhatsApp Cloud API',
            to: normalized,
            message,
            waMeUrl
        };
    }
}
