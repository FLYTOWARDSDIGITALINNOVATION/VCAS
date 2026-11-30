/**
 * fixWrongPaidMiscFees.js
 *
 * Fixes students whose misc fee breakdown shows paid = total (Paid status)
 * but whose feeBreakdown.misc items all have paid = 0 (or no items at all),
 * meaning the auto-fill bug created the record without real payment.
 *
 * Run with: node src/scripts/fixWrongPaidMiscFees.js
 */

require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const dns = require('dns');
try {
  dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);
} catch (e) {}
const mongoose = require('mongoose');
const Student  = require('../models/Student');

const connectDB = async () => {
  await mongoose.connect(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 15000,
    socketTimeoutMS: 45000,
    family: 4
  });
  console.log('[MongoDB] Connected:', mongoose.connection.host);
};

async function main() {
  await connectDB();

  // Find all students where misc.paid > 0 but no misc items have actual paid amounts
  const students = await Student.find({}).lean();

  let fixed = 0;
  let skipped = 0;

  for (const student of students) {
    const breakdown = student.feeBreakdown || {};
    const misc = breakdown.misc || {};
    const miscPaid  = Number(misc.paid  || 0);
    const miscTotal = Number(misc.total || 0);

    // Only look at records where misc shows paid
    if (miscPaid <= 0) { skipped++; continue; }

    // Check if any misc item actually records a real paid amount
    const miscItems = Array.isArray(student.allMiscItems) && student.allMiscItems.length > 0
      ? student.allMiscItems
      : (Array.isArray(misc.items) ? misc.items : []);

    const totalItemPaid = miscItems.reduce((sum, it) => sum + Number(it.paid || 0), 0);

    // If no items at all, OR all items have paid=0, this was auto-filled incorrectly
    const isWrong = miscItems.length === 0 || totalItemPaid === 0;

    if (!isWrong) { skipped++; continue; }

    console.log(`\nFIXING: ${student.name} (${student.rollNo || student._id})`);
    console.log(`  misc.paid was: ₹${miscPaid}, misc.total was: ₹${miscTotal}`);
    console.log(`  Item count: ${miscItems.length}, Total item paid: ₹${totalItemPaid}`);

    // Reset misc breakdown to 0 / Pending
    const fixedBreakdown = {
      ...breakdown,
      misc: {
        ...misc,
        paid: 0,
        total: 0,
        pending: 0,
        items: []
      }
    };

    // Recalculate overall paidFee
    const tPaid  = Number(breakdown.tuition?.paid   || 0);
    const ePaid  = Number(breakdown.exam?.paid      || 0);
    const trPaid = Number(breakdown.transport?.paid || 0);
    const newPaidFee = tPaid + ePaid + trPaid; // misc now = 0

    // Recalculate feeStatus
    const totalFee   = Number(student.totalFee || 0);
    const pendingFee = Math.max(0, totalFee - newPaidFee);
    let feeStatus = 'Pending';
    if (newPaidFee > 0 && pendingFee === 0) feeStatus = 'Paid';
    else if (newPaidFee > 0) feeStatus = 'Partial';

    await Student.updateOne(
      { _id: student._id },
      {
        $set: {
          feeBreakdown: fixedBreakdown,
          allMiscItems: fixedBreakdown.misc.items,
          paidFee:      newPaidFee,
          pendingFee:   pendingFee,
          feeStatus:    feeStatus
        }
      }
    );

    console.log(`  → Fixed. New paidFee=₹${newPaidFee}, feeStatus=${feeStatus}`);
    fixed++;
  }

  console.log(`\n✅ Done. Fixed: ${fixed} students, Skipped: ${skipped} students.`);
  await mongoose.disconnect();
}

main().catch(err => {
  console.error('Script error:', err);
  process.exit(1);
});
