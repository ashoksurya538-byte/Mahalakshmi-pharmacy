const express = require('express');
const cors = require('cors');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// --- Supabase Official API Client (Correct Key Fixed) ---
const supabaseUrl = 'https://paejqeifrgiclaetrfsu.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBhZWpxZWlmcmdpY2xhZXRyZnN1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAzNzA3MTcsImV4cCI6MjA5NTk0NjcxN30.PHH6eKsyB0CUAH30lI2UfieAJS3IfrwsIAPtVw00sco';
const supabase = createClient(supabaseUrl, supabaseKey);

// --- 2. API Routes ---

// Get all inventory from Supabase Cloud Directly
app.get('/api/inventory', async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('inventory')
            .select('*') 
            .order('id', { ascending: false });

        if (error) throw error;

        // ఫ్రంటెండ్ UI కి తగ్గట్టుగా డేటాని రీ-మ్యాప్ చేసి పంపుతున్నాం
        const formattedData = data.map(item => ({
            id: item.id,
            name: item.medicine_name || "---",
            rack: item.rack_no || "---",
            batch: item.batch_number || "--",
            expiry: item.expiry_date || "---",
            stock: item.quantity !== undefined ? item.quantity : 0,
            purchasePrice: item.purchase_price || 0,
            price: item.selling_price || 0
        }));

        res.json(formattedData);
    } catch (err) { 
        console.error("❌ GET INVENTORY ERROR:", err.message);
        res.status(500).json({ error: err.message }); 
    }
});

// Add or Update Stock Entry (Fixed UI Field Matching & SQL Sync)
app.post('/api/inventory', async (req, res) => {
    try {
        const { name, rack, batch, expiry, purchasePrice, price, stock } = req.body;
        if (!name) return res.status(400).json({ success: false, error: "Medicine name is required" });

        const cleanName = name.toLowerCase().trim();

        // 1. ⁠మెడిసిన్ ఆల్రెడీ ఉందో లేదో వెతకడం
        const { data: existItem, error: fetchErr } = await supabase
            .from('inventory')
            .select('*')
            .eq('medicine_name', cleanName)
            .maybeSingle();

        if (fetchErr) throw fetchErr;

        let result;
        if (existItem) {
            // 2. ఉంటే - స్టాక్ క్వాంటిటీని పెంచడం (UPDATE)
            const { data, error } = await supabase
                .from('inventory')
                .update({
                    quantity: (existItem.quantity || 0) + (parseInt(stock) || 0),
                    purchase_price: parseFloat(purchasePrice) || 0,
                    selling_price: parseFloat(price) || 0,
                    expiry_date: expiry,
                    rack_no: rack || "---",
                    batch_number: batch || "--"
                })
                .eq('medicine_name', cleanName)
                .select();
            
            if (error) throw error;
            result = data[0];
        } else {
            // 3. లేకపోతే - కొత్త మెడిసిన్ క్రియేట్ చేయడం (INSERT)
            const { data, error } = await supabase
                .from('inventory')
                .insert([{
                    medicine_name: cleanName,
                    rack_no: rack || "---",
                    batch_number: batch || "--",
                    expiry_date: expiry,
                    quantity: parseInt(stock) || 0,
                    purchase_price: parseFloat(purchasePrice) || 0,
                    selling_price: parseFloat(price) || 0
                }])
                .select();

            if (error) throw error;
            result = data[0];
        }

        res.json({ 
            success: true, 
            item: {
                id: result.id,
                name: result.medicine_name,
                rack: result.rack_no,
                batch: result.batch_number,
                expiry: result.expiry_date,
                stock: result.quantity,
                purchasePrice: result.purchase_price,
                price: result.selling_price
            } 
        });
    } catch (err) { 
        console.error("❌ SUPABASE INSERT ERROR:", err.message); 
        res.status(500).json({ error: err.message }); 
    }
});

// Delete Inventory Item
app.delete('/api/inventory/:id', async (req, res) => {
    try {
        const { error } = await supabase
            .from('inventory')
            .delete()
            .eq('id', req.params.id);

        if (error) throw error;
        res.json({ success: true });
    } catch (err) { 
        res.status(500).json({ error: err.message }); 
    }
});

// Reports & Analytics Routes
app.get('/api/sales', async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('sales')
            .select('id, medicine_name, quantity, purchase_price, total_price, sale_date');

        if (error) throw error;

        const formatted = data.map(item => ({
            id: item.id,
            name: item.medicine_name,
            qty_sold: item.quantity,
            purchase_price: item.purchase_price,
            selling_price: item.total_price,
            date: item.sale_date
        }));

        res.json(formatted);
    } catch (err) { 
        res.status(500).json({ error: err.message }); 
    }
});

// 🌟 GET ALL INVOICES ROUTE WITH DATE COLUMN INCLUDED & FORMATTED
app.get('/api/invoices', async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('invoices')
            .select('id, customer_name, grand_total, date') // 🔥 ఇక్కడ 'date' ని యాడ్ చేశాను
            .order('id', { ascending: false });

        if (error) throw error;

        const formatted = data.map(item => ({
            id: item.id,
            customer: item.customer_name,
            total: item.grand_total,
            // క్లౌడ్ నుండి వచ్చే UTC డేట్ ని లోకల్ ఇండియా టైమ్‌స్టాంప్ కింద మారుస్తున్నాం
            dateStr: item.date ? new Date(item.date).toLocaleString() : "---"
        }));

        res.json(formatted);
    } catch (err) { 
        console.error("❌ GET INVOICES ERROR:", err.message);
        res.status(500).json({ error: err.message }); 
    }
});

app.delete('/api/invoices/:id', async (req, res) => {
    try {
        const { error } = await supabase
            .from('invoices')
            .delete()
            .eq('id', req.params.id);

        if (error) throw error;
        res.json({ success: true });
    } catch (err) { 
        res.status(500).json({ error: err.message }); 
    }
});

// --- 📖 KHATA BOOK OFFICIAL CLOUD ENGINE ROUTES ---

// 1. GET ALL KHATA ACCOUNTS
app.get('/api/khata', async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('khata')
            .select('*');

        if (error) throw error;

        const formattedData = data.map(cust => ({
            id: cust.id,
            name: cust.customer_name || "---",
            phone: cust.phone || "---",
            dueAmount: cust.due_amount || 0,
            lastUpdated: cust.last_updated ? new Date(cust.last_updated).toLocaleString() : "---",
            history: cust.history || []
        }));

        res.json(formattedData);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 2. ADD OR UPDATE KHATA LEDGER
app.post('/api/khata', async (req, res) => {
    try {
        const { nameInput, phone, formattedDetails, calculatedAmount, now } = req.body;
        if (!nameInput) return res.status(400).json({ success: false, error: "Customer name required" });

        const cleanCust = nameInput.toLowerCase().trim();
        const creditAmt = parseFloat(calculatedAmount) || 0;

        const { data: existCust, error: fetchErr } = await supabase
            .from('khata')
            .select('*')
            .eq('customer_name', cleanCust)
            .maybeSingle();

        if (fetchErr) throw fetchErr;

        const newHistoryEntry = {
            date: now || new Date().toLocaleString(),
            details: formattedDetails || "Manual Credit Entry",
            amount: creditAmt
        };

        if (existCust) {
            let currentHistory = existCust.history;
            if (typeof currentHistory === 'string') currentHistory = JSON.parse(currentHistory || '[]');
            currentHistory.push(newHistoryEntry);

            const { error } = await supabase
                .from('khata')
                .update({
                    due_amount: parseFloat(existCust.due_amount || 0) + creditAmt,
                    phone: phone || existCust.phone || "---",
                    last_updated: new Date().toISOString(),
                    history: currentHistory
                })
                .eq('customer_name', cleanCust);

            if (error) throw error;
        } else {
            const { error } = await supabase
                .from('khata')
                .insert([{
                    customer_name: cleanCust,
                    phone: phone || "---",
                    due_amount: creditAmt,
                    last_updated: new Date().toISOString(),
                    history: [newHistoryEntry]
                }]);

            if (error) throw error;
        }

        res.json({ success: true });
    } catch (err) {
        console.error("❌ KHATA POST ERROR:", err.message);
        res.status(500).json({ error: err.message });
    }
});

// 3. PAY / UPDATE CASH IN KHATA
app.put('/api/khata/:id/pay', async (req, res) => {
    try {
        const { id } = req.params;
        const { paymentAmount, now } = req.body;
        const cashPaid = parseFloat(paymentAmount) || 0;

        const { data: cust, error: fetchErr } = await supabase
            .from('khata')
            .select('*')
            .eq('id', id)
            .single();

        if (fetchErr) throw fetchErr;

        let currentHistory = cust.history;
        if (typeof currentHistory === 'string') currentHistory = JSON.parse(currentHistory || '[]');
        
        currentHistory.push({
            date: now || new Date().toLocaleString(),
            details: "Received Cash Payment",
            amount: -cashPaid 
        });

        const { error } = await supabase
            .from('khata')
            .update({
                due_amount: Math.max(0, parseFloat(cust.due_amount || 0) - cashPaid),
                last_updated: new Date().toISOString(),
                history: currentHistory
            })
            .eq('id', id);

        if (error) throw error;
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 4. DELETE KHATA CUSTOMER
app.delete('/api/khata/:id', async (req, res) => {
    try {
        const { error } = await supabase
            .from('khata')
            .delete()
            .eq('id', req.params.id);

        if (error) throw error;
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 🌟 BILLING CHECKOUT ROUTE WITH FIXED CLOUD ISO-TIMESTAMP STORAGE
app.post('/api/checkout', async (req, res) => {
    try {
        const { custName, totals, currentBillItems } = req.body;

        for (let billItem of currentBillItems) {
            const cleanName = billItem.name.toLowerCase().trim();

            const { data: invItem } = await supabase
                .from('inventory')
                .select('quantity')
                .eq('medicine_name', cleanName)
                .maybeSingle();

            const currentStock = invItem ? invItem.quantity : 0;
            const newStock = Math.max(0, currentStock - billItem.qtySold);

            // 1. స్టాక్ తగ్గించడం
            await supabase
                .from('inventory')
                .update({ quantity: newStock })
                .eq('medicine_name', cleanName);
            
            // 2. సేల్స్ రికార్డ్ యాడ్ చేయడం (డేట్ తో సహా)
            await supabase
                .from('sales')
                .insert([{
                    invoice_number: 'INV-' + Date.now(),
                    medicine_name: billItem.name,
                    quantity: billItem.qtySold,
                    total_price: billItem.sellingPrice * billItem.qtySold,
                    sale_date: new Date().toISOString() // పక్కా క్లౌడ్ టైమ్‌స్టాంప్
                }]);
        }

        // 3. ఇన్వాయిస్ రికార్డ్ క్రియేట్ చేయడం (డేట్ తో సహా)
        await supabase
            .from('invoices')
            .insert([{
                invoice_number: 'INV-' + Date.now(),
                customer_name: custName || "Regular Customer",
                grand_total: totals.grandTotal,
                date: new Date().toISOString() // 🔥 ఇక్కడ డేటాబేస్ లో పక్కాగా డేట్ సేవ్ అవుతుంది
            }]);

        // 4. ఖాతా బుక్ అప్‌డేట్ లాజిక్
        if (custName) {
            const cleanCust = custName.toLowerCase().trim();
            const { data: khataItem } = await supabase
                .from('khata')
                .select('*')
                .eq('customer_name', cleanCust)
                .maybeSingle();

            if (khataItem) {
                await supabase
                    .from('khata')
                    .update({ 
                        due_amount: parseFloat(khataItem.due_amount || 0) + parseFloat(totals.grandTotal), 
                        last_updated: new Date().toISOString() 
                    })
                    .eq('customer_name', cleanCust);
            } else {
                await supabase
                    .from('khata')
                    .insert([{
                        customer_name: cleanCust,
                        due_amount: totals.grandTotal,
                        last_updated: new Date().toISOString()
                    }]);
            }
        }
        res.json({ success: true });
    } catch (err) { 
        console.error("Checkout Route Error:", err.message);
        res.status(500).json({ error: err.message }); 
    }
});

// Serve frontend natively
app.use(express.static(path.join(__dirname)));
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// --- 3. Start Server Always ---
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`🚀 Node Server running live and listening on port ${PORT}`);
});