/**
 * ============================================================================
 * @module      utils/supplierGateway.js
 * @description Wholesale Airtime/Data Delivery Dispatcher via Africa's Talking
 * ============================================================================
 */

require('dotenv').config();

const cleanEnvVar = (val) => {
    if (!val) return '';
    return val.toString().trim().replace(/^['"]|['"]$/g, '');
};

const username = cleanEnvVar(process.env.AT_USERNAME) || 'sandbox';
const apiKey = cleanEnvVar(process.env.AT_API_KEY);

const AfricasTalking = require('africastalking')({
    apiKey: apiKey,
    username: username
});

const airtime = AfricasTalking.AIRTIME;

/**
 * Normalizes a Kenyan or international MSISDN into +254... E.164 format.
 *
 * @param {string} phoneNumber
 * @returns {string}
 */
function formatE164Phone(phoneNumber) {
    let formatted = phoneNumber ? phoneNumber.toString().trim() : '';

    if (!formatted) {
        return '';
    }

    if (formatted.startsWith('0')) {
        formatted = `+254${formatted.slice(1)}`;
    } else if (formatted.startsWith('254')) {
        formatted = `+${formatted}`;
    } else if (!formatted.startsWith('+')) {
        formatted = `+${formatted}`;
    }

    return formatted;
}

/**
 * Dispatches automated airtime / bundle value to a customer's phone number.
 *
 * @param {string} phoneNumber Destination MSISDN (e.g., 0712345678, 254712345678, or +254712345678)
 * @param {number|string} amount Value to dispatch in KES
 * @returns {Promise<{success: boolean, transactionId: string, raw?: object, error?: string}>}
 */
async function dispatchWholesaleResource(phoneNumber, amount) {
    try {
        const formattedPhone = formatE164Phone(phoneNumber);
        const numericAmount = Number(amount);

        if (!formattedPhone || Number.isNaN(numericAmount) || numericAmount <= 0) {
            const invalidMsg = `Invalid dispatch parameters: phone=${phoneNumber}, amount=${amount}`;
            console.error(`❌ [SUPPLIER GATEWAY VALIDATION ERROR]: ${invalidMsg}`);
            return {
                success: false,
                transactionId: `INVALID_${Date.now()}`,
                error: invalidMsg
            };
        }

        const formattedAmount = numericAmount.toFixed(2);
        console.log(`📡 [SUPPLIER GATEWAY]: Initiating Africa's Talking dispatch of KES ${formattedAmount} to ${formattedPhone}...`);

        const options = {
            recipients: [
                {
                    phoneNumber: formattedPhone,
                    currencyCode: 'KES',
                    amount: formattedAmount
                }
            ]
        };

        const response = await airtime.send(options);
        console.log('📦 [SUPPLIER RAW RESPONSE]:', JSON.stringify(response));

        if (response && Array.isArray(response.responses) && response.responses.length > 0) {
            const recipientResult = response.responses[0];

            if (recipientResult.status === 'Success') {
                console.log(`✅ [PROVISION SUCCESS] Transaction ID: ${recipientResult.transactionId}`);
                return {
                    success: true,
                    transactionId: recipientResult.transactionId,
                    raw: response
                };
            }

            const rejectionReason = recipientResult.errorMessage || recipientResult.status || 'Unknown supplier rejection';
            console.error(`⚠️ [SUPPLIER GATEWAY REJECTED]: ${rejectionReason}`);
            return {
                success: false,
                transactionId: `ERR_${Date.now()}`,
                error: rejectionReason,
                raw: response
            };
        }

        const emptyResponseError = 'Empty or malformed response from Africa\'s Talking Airtime API';
        console.error(`⚠️ [SUPPLIER GATEWAY WARNING]: ${emptyResponseError}`);
        return {
            success: false,
            transactionId: `EMPTY_${Date.now()}`,
            error: emptyResponseError,
            raw: response
        };
    } catch (error) {
        console.error('❌ [SUPPLIER GATEWAY CRITICAL ERROR]: Failed to dispatch resource:', error.message);
        if (error.cause) {
            console.error('❌ [SUPPLIER GATEWAY CAUSE]:', error.cause);
        }
        return {
            success: false,
            transactionId: `FAIL_LOG_${Date.now()}`,
            error: error.message
        };
    }
}

module.exports = { dispatchWholesaleResource };