import express from "express";
import cors from "cors";
import bodyParser from "body-parser";
import connectDB from "./db.js";
import Transaction from "./models/Transaction.js";
import Wallet from "./models/Wallet.js";

import { Configuration, PlaidApi, PlaidEnvironments } from "plaid";
const config = new Configuration({
  basePath: PlaidEnvironments.sandbox,
  baseOptions: {
    headers: {
      "PLAID-CLIENT-ID": "692e026d2663c0002382a517",
      "PLAID-SECRET": "193f2b845e3b5d0bf914156ca9732b",
    },
  },
});
const plaidClient = new PlaidApi(config);

const app = express();
app.use(bodyParser.json());
app.use(cors({
    origin: 'http://localhost:5173',
}));

app.post("/create_link_token", async (req, res) => {
  try {
    const response = await plaidClient.linkTokenCreate({
      user: { client_user_id: "test-user-123" },
      client_name: "plaid test",
      products: ["transactions"],
      country_codes: ["GB"],
      language: "en",
      // webhook: "https://webhook.site/3b7072a6-dce9-4806-8de8-d63433a80867",
      webhook:"https://eyesome-nongilled-cayla.ngrok-free.dev/webhook/plaid",
    });

    res.json(response.data);
  } catch (error) {
    console.error(
      "Plaid error full:",
      error.response || error.message || error,
    );
    res.status(500).json(error.response?.data || { message: error.message });
  }
});
app.post("/exchange_public_token", async (req, res) => {
  try {
    const { public_token } = req.body;
    const response = await plaidClient.itemPublicTokenExchange({
      public_token,
    });

    res.json(response.data);
    console.log("Response data:", response.data);
  } catch (error) {
    console.error("Plaid error:", error.response?.data || error.message);
    res.status(500).json(error.response?.data || error.message);
  }
});
app.post("/payment_initiation/recipient/create", async (req, res) => {
  try {
    const response = await plaidClient.paymentInitiationRecipientCreate({
      name: "Test Merchant 4",
      iban: "GB33BUKB20201555555555",
      address: {
        street: ["2 Test Street"],
        city: "London",
        postal_code: "E1 8QS",
        country: "GB",
      },
    });
    console.log("Recipient Created:", response.data);
    res.json(response.data);
  } catch (error) {
    console.error("Recipient creation error:", error.response || error.message);
    res.status(500).json(error.response?.data || { message: error.message });
  }
});
app.post("/payment_initiation/payment/create", async (req, res) => {
  try {
    const { recipient_id, amount, walletId } = req.body;

    let wallet = await Wallet.findOne({ userId: walletId });

    if (!wallet) {
      wallet = new Wallet({
        userId: walletId,
        currency: "EUR",
        balance: 0,
      });
      await wallet.save();
      console.log("New wallet created:", wallet._id);
    } else {
      console.log(
        "Existing wallet found:",
        wallet._id,
        "Balance:",
        wallet.balance,
      );
    }

    const response = await plaidClient.paymentInitiationPaymentCreate({
      recipient_id,
      amount: {
        currency: "EUR",
        value: parseFloat(amount),
      },
      reference: "Test Payment",
    });

    const payment_id = response.data.payment_id;

    try {
      const transaction = await Transaction.create({
        paymentId: payment_id,
        amount: parseFloat(amount),
        walletId: wallet._id,
        status: "pending",
        plaidStatus: "PENDING",
      });

      console.log("Transaction saved:", transaction._id);

      return res.json({
        payment: response.data,
        transaction,
        wallet,
      });
    } catch (createErr) {
      if (createErr && createErr.code === 11000) {
        console.log(
          "Duplicate transaction detected for payment_id:",
          payment_id,
        );
        const existing = await Transaction.findOne({ paymentId: payment_id });
        if (existing) {
          existing.status = response.data.status === "PAYMENT_STATUS_INPUT_NEEDED" ? "pending" : existing.status;
          existing.plaidStatus = response.data.status;
          await existing.save();
          console.log(
             `Updated existing transaction ${existing._id} to ${response.data.status}`,
          );
          return res.json({
            payment: response.data,
            transaction: existing,
            wallet,
            note: "Existing transaction updated",
          });
        }
      }
      throw createErr;
    }
  } catch (error) {
    console.error(
      "Payment creation error:",
      error.response?.data || error.message,
    );
    res.status(500).json(error.response?.data || error.message);
  }
});

app.get("/wallet/:userId", async (req, res) => {
  try {
    const { userId } = req.params;
    const wallet = await Wallet.findOne({ userId });

    if (!wallet) {
      return res.status(404).json({ message: "Wallet not found" });
    }

    res.json(wallet);
  } catch (error) {
    console.error("Wallet fetch error:", error.message);
    res.status(500).json({ message: error.message });
  }
});

app.get("/transactions/:userId", async (req, res) => {
  try {
    const { userId } = req.params;

    const wallet = await Wallet.findOne({ userId });
    if (!wallet) {
      return res.status(404).json({ message: "Wallet not found" });
    }

    const transactions = await Transaction.find({ walletId: wallet._id }).sort({
      createdAt: -1,
    });
    res.json(transactions);
  } catch (error) {
    console.error("Transactions fetch error:", error.message);
    res.status(500).json({ message: error.message });
  }
});
app.get("/payment_initiation/payment/get/:payment_id", async (req, res) => {
  try {
    const { payment_id } = req.params;
    if (!payment_id) {
      return res.status(400).json({ message: "payment_id is required in URL" });
    }

    console.log("payment id:", payment_id);

    const response = await plaidClient.paymentInitiationPaymentGet({
      payment_id,
    });

    console.log("Payment get response:", response.data);
    return res.json(response.data);
  } catch (error) {
    console.error(
      "Payment fetch error:",
      error.response?.data || error.message,
    );
  }
});

// manual status checking 
// server.js mein yeh endpoints add karo

// 1. Polling endpoint (check status every few seconds)
app.post("/poll_payment_status/:payment_id", async (req, res) => {
  try {
    const { payment_id } = req.params;
    
    console.log(`Polling status for: ${payment_id}`);
    
    // Get current status from Plaid
    const paymentStatus = await plaidClient.paymentInitiationPaymentGet({
      payment_id
    });
    
    const transaction = await Transaction.findOne({ paymentId: payment_id });
    
    if (!transaction) {
      return res.json({
        payment_id,
        plaid_status: paymentStatus.data.status,
        message: "Transaction not found in DB"
      });
    }
    
    // Update if status changed
    if (transaction.plaidStatus !== paymentStatus.data.status) {
      console.log(`Status changed: ${transaction.plaidStatus} → ${paymentStatus.data.status}`);
      
      transaction.plaidStatus = paymentStatus.data.status;
      
      if (paymentStatus.data.status === "PAYMENT_STATUS_COMPLETED") {
        transaction.status = "completed";
        
        // Update wallet
        const wallet = await Wallet.findById(transaction.walletId);
        if (wallet) {
          wallet.balance += transaction.amount;
          await wallet.save();
        }
      } else if (paymentStatus.data.status === "PAYMENT_STATUS_FAILED") {
        transaction.status = "failed";
      }
      
      await transaction.save();
    }
    
    res.json({
      payment_id,
      plaid_status: paymentStatus.data.status,
      db_status: transaction.status,
      updated: transaction.updatedAt
    });
    
  } catch (error) {
    console.error("Polling error:", error);
    res.status(500).json({ message: error.message });
  }
});
// webhook ›
app.post("/webhook/plaid", async (req, res) => {
  console.log("PLAID WEBHOOK RECEIVED");
  const { webhook_type, webhook_code, payment_id } = req.body;
  console.log("Webhook data:", req.body);
  res.sendStatus(200);

  if (webhook_type === "PAYMENT_INITIATION") {
    try {
      const transaction = await Transaction.findOne({ paymentId: payment_id });

      if (!transaction) {
        console.error(`Transaction not found for payment_id: ${payment_id}`);
        return;
      }

      if (webhook_code === "PAYMENT_PENDING") {
        console.log("Payment pending for:", payment_id);
        transaction.status = "pending";
        transaction.plaidStatus = "PENDING";
        await transaction.save();
      }

      if (webhook_code === "PAYMENT_COMPLETED") {
        console.log("Payment completed for:", payment_id);

        transaction.status = "completed";
        transaction.plaidStatus = "COMPLETED";

        const wallet = await Wallet.findById(transaction.walletId);
        if (wallet) {
          wallet.balance += transaction.amount;
          await wallet.save();
          console.log(
            `Added ${transaction.amount} to wallet ${wallet._id}. New balance: ${wallet.balance}`,
          );
        } else {
          console.error(`Wallet not found for transaction: ${transaction._id}`);
        }

        await transaction.save();
      }

      if (webhook_code === "PAYMENT_FAILED") {
        console.log("Payment failed for:", payment_id);
        transaction.status = "failed";
        transaction.plaidStatus = "FAILED";
        await transaction.save();
      }
    } catch (error) {
      console.error("Error processing webhook:", error);
    }
  }
});


// app.post("/test/webhook/complete/:payment_id", async (req, res) => {
//   try {
//     const { payment_id } = req.params;
//     console.log("payment id checking", req.params);
//     const transaction = await Transaction.findOne({ paymentId: payment_id });
//     if (!transaction) {
//       return res.status(404).json({ message: "Transaction not found" });
//     }

//     transaction.status = "completed";
//     transaction.plaidStatus = "COMPLETED";

//     const wallet = await Wallet.findById(transaction.walletId);
//     if (wallet) {
//       wallet.balance += transaction.amount;
//       await wallet.save();
//       console.log(
//         `Added ${transaction.amount} to wallet ${wallet._id}. New balance: ${wallet.balance}`,
//       );
//     } else {
//       console.error(`Wallet not found for transaction: ${transaction._id}`);
//     }

//     await transaction.save();

//     res.json({
//       message: "Payment completed successfully",
//       transaction,
//       wallet,
//     });
//   } catch (error) {
//     console.error("Error completing payment:", error);
//     res.status(500).json({ message: error.message });
//   }
// });
const PORT = process.env.PORT || 3000;
connectDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.error("Failed to start server:", error);
    process.exit(1);
  });

// webhook
// app.post("/payment_initiation/payment/reverse", async (req, res) => {
//   try {
//     const { payment_id } = req.body;

//     const response = await plaidClient.paymentInitiationPaymentReverse({
//       payment_id,
//     });

//     res.json(response.data);
//   } catch (error) {
//     console.error(
//       "Payment reverse error:",
//       error.response?.data || error.message,
//     );
//     res.status(500).json(error.response?.data || error.message);
//   }
// });
