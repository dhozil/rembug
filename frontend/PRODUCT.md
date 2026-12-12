# PRODUCT.md — Rembug

Product truth. Design decisions live in `../DESIGN.md`; this file only records what the product
is, who uses it, and the words we use for it.

## One line

Rembug holds a buyer's money with a contract and settles the dispute with a verdict, so small
trades between people who do not fully trust each other can close without a middleman.

## Who it is for

| Person | Situation | What they need from the UI |
|---|---|---|
| **Seller** (home baker, thrift seller, pre-order organiser) | Sells through chat groups and social feeds, ships days after payment. | To write a promise that can be judged, to see the money is really held before shipping, and to be paid without chasing anyone. |
| **Buyer** (cash-on-delivery, pre-order backer) | Pays before holding the goods, with no recourse beyond a chat thread. | To know who is holding their money, how long they have to complain, and what happens if the goods are wrong. |
| **Observer** (community admin, mediator, curious reader) | Has no wallet, or has no stake in the deal. | To read any docket end to end without connecting anything. |

## The three jobs (navigation is built on these)

1. **Trade** — write a deal, take a side, move it forward.
2. **Track** — see what is happening, whose turn it is, what is mine.
3. **Trust** — look up a seller's record before paying them.

Everything else (rules, fee, time limits, contract address) is reference material and must never
compete with these three for attention.

## Accounts (the axis every screen turns on)

- A **seller** writes a deal. They are the only one who can write it; the contract records them.
- A **buyer** opens that deal's link and **locks** the price. Funding is what creates the buyer.
- A deal with no buyer is a **draft** and means nothing has been paid.
- So the app has two primary actions, never one: **write a deal** (seller) and **open a deal**
  (buyer, by link or docket number).

## Words (one name per thing)

deal · docket (a deal's public file) · evidence · verdict · appeal · claim window · escrow ·
payout · credit (a balance the contract owes a wallet) · GEN · Studionet

"Rembug" is the product name and nothing else. Do not use it as a verb or a category.

## Not this

- Not a marketplace: it does not list, rank, or search goods, and it never holds a picture.
- Not a legal institution or an insurer: a verdict is the parties' agreement, executed in code.
- Not a mediator's tool: no admin can move funds; the assessor is a GenVM read of the evidence.
- GEN on Studionet carries no monetary value; no copy may imply otherwise.

## Known limits (state them, do not hide them)

- Identity is a wallet address. There is no username, photo, or profile page for a person.
- Evidence is a public URL; six links per deal, three per side.
- The claim window is 14 days after shipping, the seller's reply window is 1 hour, the appeal
  window is 3 days with a 5% bond.
