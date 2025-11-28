const xml2js = require('xml2js');

/**
 * Parse XML invoice content and extract structured data
 * @param {string} xmlContent - Raw XML content
 * @returns {Promise<Object>} - Parsed invoice data
 */
async function parseInvoiceXml(xmlContent) {
    const parser = new xml2js.Parser({
        explicitArray: false,
        ignoreAttrs: false,
        trim: true
    });

    const result = await parser.parseStringPromise(xmlContent);
    const hdon = result.HDon;
    const dlhdon = hdon.DLHDon;
    const ttchung = dlhdon.TTChung;
    const ndhdon = dlhdon.NDHDon;
    const nban = ndhdon.NBan;
    const nmua = ndhdon.NMua;
    const ttoan = ndhdon.TToan;

    // Extract invoice data
    const invoice = {
        // Thông tin chung
        version: getVal(ttchung, 'PBan'),
        invoice_name: getVal(ttchung, 'THDon'),
        invoice_series: getVal(ttchung, 'KHMSHDon'),
        invoice_template: getVal(ttchung, 'KHHDon'),
        invoice_number: getVal(ttchung, 'SHDon'),
        issue_date: getVal(ttchung, 'NLap'),
        currency: getVal(ttchung, 'DVTTe') || 'VND',
        exchange_rate: parseFloat(getVal(ttchung, 'TGia')) || 1,
        payment_method: getVal(ttchung, 'HTTToan'),
        tax_authority_code: getVal(ttchung, 'MSTTCGP'),

        // Bên bán
        seller_name: getVal(nban, 'Ten'),
        seller_tax_code: getVal(nban, 'MST'),
        seller_address: getVal(nban, 'DChi'),
        seller_phone: getVal(nban, 'SDThoai'),
        seller_email: getVal(nban, 'DCTDTu'),

        // Bên mua
        buyer_name: getVal(nmua, 'Ten'),
        buyer_tax_code: getVal(nmua, 'MST'),
        buyer_address: getVal(nmua, 'DChi'),
        buyer_code: getVal(nmua, 'MKHang'),
        buyer_email: getVal(nmua, 'DCTDTu'),

        // Tổng tiền
        total_before_tax: parseFloat(getVal(ttoan, 'TgTCThue')) || 0,
        total_tax: parseFloat(getVal(ttoan, 'TgTThue')) || 0,
        total_discount: parseFloat(getVal(ttoan, 'TTCKTMai')) || 0,
        total_amount: parseFloat(getVal(ttoan, 'TgTTTBSo')) || 0,
        total_amount_words: getVal(ttoan, 'TgTTTBChu'),
    };

    // Extract RefID and TransactionID from TTKhac
    const ttkhac = dlhdon.TTKhac;
    if (ttkhac && ttkhac.TTin) {
        const ttinList = Array.isArray(ttkhac.TTin) ? ttkhac.TTin : [ttkhac.TTin];
        ttinList.forEach(item => {
            if (item.TTruong === 'RefID') {
                invoice.ref_id = item.DLieu;
            } else if (item.TTruong === 'TransactionID') {
                invoice.transaction_id = item.DLieu;
            }
        });
    }

    // Extract line items
    const items = [];
    const dshhdvu = ndhdon.DSHHDVu;
    if (dshhdvu && dshhdvu.HHDVu) {
        const hhdvuList = Array.isArray(dshhdvu.HHDVu) ? dshhdvu.HHDVu : [dshhdvu.HHDVu];

        hhdvuList.forEach(item => {
            const lineItem = {
                line_number: parseInt(getVal(item, 'STT')) || 0,
                item_type: parseInt(getVal(item, 'TChat')) || 1,
                item_code: getVal(item, 'MHHDVu'),
                item_name: getVal(item, 'THHDVu'),
                unit: getVal(item, 'DVTinh'),
                quantity: parseFloat(getVal(item, 'SLuong')) || 0,
                unit_price: parseFloat(getVal(item, 'DGia')) || 0,
                discount_rate: parseFloat(getVal(item, 'TLCKhau')) || 0,
                discount_amount: parseFloat(getVal(item, 'STCKhau')) || 0,
                subtotal: parseFloat(getVal(item, 'ThTien')) || 0,
                vat_rate: getVal(item, 'TSuat'),
                vat_amount: 0,
                amount_after_tax: 0
            };

            // Extract VAT from TTKhac
            if (item.TTKhac && item.TTKhac.TTin) {
                const itemTtinList = Array.isArray(item.TTKhac.TTin) ? item.TTKhac.TTin : [item.TTKhac.TTin];
                itemTtinList.forEach(ttin => {
                    if (ttin.TTruong === 'VATAmount') {
                        lineItem.vat_amount = parseFloat(ttin.DLieu) || 0;
                    } else if (ttin.TTruong === 'AmountAfterTax') {
                        lineItem.amount_after_tax = parseFloat(ttin.DLieu) || 0;
                    }
                });
            }

            items.push(lineItem);
        });
    }

    // Extract tax summary
    const taxSummary = [];
    if (ttoan.THTTLTSuat && ttoan.THTTLTSuat.LTSuat) {
        const ltsuat = ttoan.THTTLTSuat.LTSuat;
        const ltsuatList = Array.isArray(ltsuat) ? ltsuat : [ltsuat];

        ltsuatList.forEach(ts => {
            taxSummary.push({
                vat_rate: getVal(ts, 'TSuat'),
                taxable_amount: parseFloat(getVal(ts, 'ThTien')) || 0,
                tax_amount: parseFloat(getVal(ts, 'TThue')) || 0
            });
        });
    }

    return {
        invoice,
        items,
        taxSummary
    };
}

/**
 * Safely get value from object
 */
function getVal(obj, key) {
    if (!obj) return null;
    const val = obj[key];
    if (val === undefined || val === null) return null;
    if (typeof val === 'object' && val._) return val._;
    return val.toString().trim();
}

module.exports = { parseInvoiceXml };
