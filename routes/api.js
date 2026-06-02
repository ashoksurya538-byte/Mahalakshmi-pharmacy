const express = require('express');
const router = express.Router();
const pool = require('../db'); // ఒక ఫోల్డర్ బయట ఉన్న db.js ని లింక్ చేస్తున్నాం

// -------------------------------------------------------------
// 1. కొత్త మందుల స్టాక్ యాడ్ చేయడానికి (Rack ఆప్షన్‌తో)
router.post('/medicines', async (req, res) => {
    const { name, batch_no, expiry_date, price_per_unit, stock_quantity, rack } = req.body;
    try {
        const newMedicine = await pool.query(
            `INSERT INTO medicines (name, batch_no, expiry_date, price_per_unit, stock_quantity, rack) 
             VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
            [name, batch_no, expiry_date, price_per_unit, stock_quantity, rack]
        );
        res.json({ success: true, message: "మందుల స్టాక్ యాడ్ అయింది!", data: newMedicine.rows[0] });
    } catch (err) {
        console.error(err.message);
        res.status(500).json({ error: "Server Error" });
    }
});

// -------------------------------------------------------------
// 2. ఉన్న మందుల స్టాక్ అంతా చూడటానికి (Get All Medicines)
// -------------------------------------------------------------
router.get('/medicines', async (req, res) => {
    try {
        const allMedicines = await pool.query("SELECT * FROM medicines ORDER BY name ASC");
        res.json(allMedicines.rows);
    } catch (err) {
        console.error(err.message);
        res.status(500).json({ error: "Server Error" });
    }
});

// -------------------------------------------------------------
// 3. కౌంటర్ బిల్లింగ్ & స్టాక్ అప్‌డేట్ API (Generate Bill)
// -------------------------------------------------------------
router.post('/generate-bill', async (req, res) => {
    const { customer_name, items } = req.body; 
    // items అనేది ఒక Array రూపంలో ఉంటుంది: [{medicine_id: 1, quantity: 5, price: 10}, ...]

    try {
        // బిల్లు మొత్తం ధర లెక్కించడం
        let total_amount = 0;
        items.forEach(item => {
            total_amount += item.quantity * item.price;
        });

        // ఎర్రర్స్ రాకుండా ఉండటానికి DATABASE TRANSACTION స్టార్ట్ చేస్తున్నాం
        await pool.query('BEGIN');

        // A. మెయిన్ బిల్లును 'bills' టేబుల్‌లో సేవ్ చేయడం
        const newBill = await pool.query(
            "INSERT INTO bills (customer_name, total_amount) VALUES ($1, $2) RETURNING bill_id",
            [customer_name, total_amount]
        );
        const billId = newBill.rows[0].bill_id;

        // B. లూప్ ఉపయోగించి ప్రతి మందును 'bill_items' లో సేవ్ చేయడం + స్టాక్ తగ్గించడం
        for (let item of items) {
            // 1. బిల్ ఐటమ్ ఇన్సర్ట్
            await pool.query(
                "INSERT INTO bill_items (bill_id, medicine_id, quantity, price) VALUES ($1, $2, $3, $4)",
                [billId, item.medicine_id, item.quantity, item.price]
            );

            // 2. మందుల టేబుల్‌లో స్టాక్ తగ్గించడం (Stock Update)
            await pool.query(
                "UPDATE medicines SET stock_quantity = stock_quantity - $1 WHERE id = $2",
                [item.quantity, item.medicine_id]
            );
        }

        // అన్నీ పర్ఫెక్ట్‌గా జరిగితే డేటాను డేటాబేస్‌లో పక్కాగా సేవ్ చేయాలి (COMMIT)
        await pool.query('COMMIT');

        res.json({ success: true, message: "బిల్లు సక్సెస్‌ఫుల్‌గా జనరేట్ అయింది!", bill_id: billId, total_amount });

    } catch (err) {
        // మధ్యలో ఏ చిన్న తప్పు జరిగినా పాత డేటా అలాగే ఉంటుంది (ROLLBACK)
        await pool.query('ROLLBACK');
        console.error(err.message);
        res.status(500).json({ error: "బిల్లింగ్ చేయడంలో సమస్య వచ్చింది." });
    }
});

module.exports = router;