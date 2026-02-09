# Plaid Wallet API

A Node.js application that integrates with Plaid for payment processing and manages wallet balances with MongoDB.

## Features

- Plaid payment initiation
- Wallet management with balance tracking
- Transaction tracking with automatic balance updates
- Webhook integration for real-time payment status updates

## Setup

1. Install dependencies:
```bash
npm install
```

2. Set up environment variables:
```bash
# Create a .env file
MONGODB_URI=mongodb://localhost:27017/plaid-wallet
PORT=3000
```

3. Start MongoDB (make sure it's running on localhost:27017)

4. Start the server:
```bash
npm start
```

## API Endpoints

### Wallet Endpoints

#### Create Wallet
```http
POST /wallet/create
Content-Type: application/json

{
  "userId": "user123",
  "currency": "USD" // optional, defaults to USD
}
```

#### Get Wallet
```http
GET /wallet/:userId
```

### Transaction Endpoints

#### Create Transaction
```http
POST /transaction/create
Content-Type: application/json

{
  "amount": 100.50,
  "walletId": "wallet_id_here",
  "paymentId": "plaid_payment_id_here"
}
```

#### Update Transaction Status
```http
POST /transaction/update-status
Content-Type: application/json

{
  "paymentId": "plaid_payment_id_here",
  "plaidStatus": "COMPLETED" // PENDING, COMPLETED, or FAILED
}
```

#### Get Transactions for Wallet
```http
GET /transactions/:walletId
```

### Plaid Endpoints

#### Create Link Token
```http
POST /create_link_token
```

#### Exchange Public Token
```http
POST /exchange_public_token
Content-Type: application/json

{
  "public_token": "public_token_here"
}
```

#### Create Payment
```http
POST /payment_initiation/payment/create
Content-Type: application/json

{
  "recipient_id": "recipient_id_here",
  "amount": 100.50
}
```

#### Get Payment Status
```http
GET /payment_initiation/payment/get/:payment_id
```

### Webhook

#### Plaid Webhook
```http
POST /webhook/plaid
```

## Database Schema

### Wallet
- `userId`: String (unique identifier for user)
- `currency`: String (currency code, defaults to USD)
- `balance`: Number (current wallet balance)
- `createdAt`: Date
- `updatedAt`: Date

### Transaction
- `amount`: Number
- `status`: String (pending, completed, failed)
- `plaidStatus`: String (PENDING, COMPLETED, FAILED)
- `paymentId`: String (Plaid payment ID)
- `walletId`: ObjectId (reference to Wallet)
- `createdAt`: Date
- `updatedAt`: Date

## How It Works

1. Create a wallet for a user
2. Create a transaction with amount and wallet ID
3. When Plaid payment is completed (via webhook or manual status update), the transaction amount is automatically added to the wallet balance
4. The system tracks all transactions and maintains wallet balances accurately

## Notes

- The application uses MongoDB with Mongoose for data modeling
- Plaid sandbox environment is configured for testing
- Webhook endpoint automatically updates transaction status and wallet balance when payment status changes from Plaid
