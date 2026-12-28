# Khata user guide

Type every amount as a positive number. The app works out the sign.

## Set up once

1. **Accounts → Add account** for each bank account, card, cash, investment and loan. For a card or loan, the starting balance is what you owe.
2. For a card, also enter the billing day and due day.
3. **Home → Settings:** set "Month starts on day" to your salary day, and a safety amount.
4. **Bills → Repeating:** add salary, rent, EMIs, SIPs and subscriptions.

## Everyday money

| What happened | What to do |
| --- | --- |
| You bought something from your bank, cash or wallet | **Add** → Spending, pick that account |
| You bought something on a credit card | **Add** → Spending, pick the card |
| You got paid | Record it from **Bills**, or **Add** → Income |
| Money came back for a purchase | **Add** → Spending, pick the category, open **More**, tick **Refund** |
| One purchase covers two categories | **Add**, then add the entry, open it from Spending and tap **Split** |
| A big purchase you won't repeat | Open **More**, tick **One-time purchase** |
| You moved money between your own accounts | **Add** → Move money between accounts |
| You withdrew cash | Move money from bank to cash |
| You invested | Move money from bank to the investment account |
| A wrong entry | Open it from **Spending**, then edit or delete it |

## Credit cards

A purchase on a card counts as spending **once**, on the day you buy. Paying the bill is a transfer, so it is not counted again.

Example: you spend ₹3,000 on your card.

| Step | Spending total | Bank | Owed on card |
| --- | --- | --- | --- |
| Buy, recorded as Spending on the card | up ₹3,000 | no change | ₹3,000 |
| Pay the bill with **Pay this card** | no change | down ₹3,000 | ₹0 |

- **Safe to spend** already subtracts what you owe on cards, so paying the bill does not lower it again.
- **Never record a bill payment as Spending.** That would count it twice.
- **The bill:** after the billing day, open **Bills**, tap "Add the bill for…", check the total and save. Then **Pay this bill**.
- **The bill came a few days early or late:** set **Bill date** to the date printed on it. Purchases are split at that date, and you do not need to change the card. If it arrives early, open **All bills** and tap **The bill has already arrived**.\n- **Part payment:** pay a smaller amount. The bill shows what is left.
- **A different total:** if the bill doesn't match what the app has recorded, tap **Check this period**. Add what is missing, including fees and interest, as Spending on the card.

## An EMI on your card

The app has no special EMI feature. Track it as a repeating payment, so only each month's instalment counts as spending.

Under **Bills → Repeating**, add:

| Field | What to enter |
| --- | --- |
| Type | Spending |
| Account | Your credit card |
| Category | Money costs → Loan EMI |
| Amount | The monthly instalment, with any interest and GST on your statement |
| How often | Every month |
| First due date | The day it next shows on your card statement |
| End date | The date of the last instalment |

- Each month, tap **Record it** on the Bills page. Paying the card bill later does not count it again.
- **Don't also count the full purchase.** If you already added the whole amount as spending, delete that entry. If an imported statement shows the purchase and then its reversal into EMI, skip both rows.
- **The instalments still to come are not shown as owed**, so net worth looks higher than it is. To fix that, add a **Loan** account for the EMI and use **Update value** to enter what is left every so often. Don't record payments against that loan, because the card entries already cover them.

## Repeating payments

- Add them under **Bills → Repeating**.
- When one is paid, tap **Record it** on the Bills page. Nothing is recorded on its own. If you import that account's statements, skip this and let the import recognise the payment.
- The app does not send reminders yet.

## Importing a statement

Excel and CSV files work. Card PDF statements are not supported yet.

1. **Accounts → Import a statement**, pick the account and file.
2. Check the columns and preview, then review.
3. On the review screen:
   - "Updates your entry" means you had already typed it, so it is not added twice.
   - **Your repeating payment** means the row is your salary, rent or SIP. It is ticked for you when the amount is the usual one. Leave it ticked so it is not counted again.
   - **Card bill payment** is ticked for rows that look like one. Pick the account that paid it. Untick it for a refund.
   - If a row is offered as a **Transfer** between your accounts, tick it.
   - Pick categories. **Always use this for…** remembers your choice.
4. **Save import.** To reverse it, go to **Settings → Import history → Undo this import**.

## Budgets

**Spending → Budgets**, pick a category, enter a monthly limit. Home shows the ones that are over or being spent fast.

## Forecast and what-if

**Forecast** shows your bank and cash balance for the next 12 months. Open **How this is worked out** to check it. Card spending leaves the bank a month later.

To try an idea without changing anything real:

1. **Forecast → New scenario**, then **Add a change**.
2. Enter only the difference. Rent going from ₹25,000 to ₹30,000 is ₹5,000 more.

| Idea | What changes | How often |
| --- | --- | --- |
| A trip or a gadget | Spend more | Once |
| A rent rise | Spend more | Every month |
| Cancelling a subscription | Spend less | Every month |
| A pay rise | Earn more | Every month |
| A bonus | Earn more | Once |

Use the **On/Off** switches to combine scenarios. For a one-time cost, the scenario page says whether you can afford it and, if not, from which month.

## Investments, loans and net worth

- Open an investment or loan account and use **Update value** about once a month.
- Tap the net worth figure on **Accounts** to see the total.

## When a balance is wrong

Open the bank, cash or card account, tap "Bank shows a different balance?" (or "Statement shows a different amount?" for a card) and type the real figure.

## Sort many entries at once

Open **Home → To sort out**, or **Spending → Sort categories**. Entries are grouped by who was paid. Pick a category and press **Save** to fill the whole group. Leave **Remember for next time** ticked and later imports get the same category.

## Shorter names

A long bank line such as a UPI transfer shows as just the name in it. Open the entry to see the full text.

## See how spending changes

**Spending** shows up to 6 months, and which categories went up or down. For an unfinished month, both months are compared up to the same day.

## Savings goals

Open **Accounts → Savings goals**. Add what you are saving for, the amount and, if you like, the month you need it by. Use **Set aside** or **Take out** to record progress. This is a note of your plan: it does not move money, change a balance or change safe to spend.

## A SIP or transfer recorded as spending

Open the entry and tap **This was an investment or transfer**. Pick where the money went, then **Make it a transfer**. It stops counting as spending, and your bank balance stays the same. For future months, set the SIP's type to **Transfer** under **Bills → Repeating**.

To move several at once, such as a year of SIPs, open **Sort categories**, tap **These were investments or transfers** under that name, pick the account and tap **Move all**. For later imports, add the SIP under **Bills → Repeating** as a **Transfer** and the review screen will recognise it.

## A payment you already have is still shown as due

Open **Bills**. Under **Looks already paid**, tap **Yes, same payment**. Don't use **Record it**, which would add it a second time.

## A card bill payment recorded as a refund

Open the entry on the card, tap **This was a card bill payment**, pick the account that paid it, then **Make it a transfer**.

