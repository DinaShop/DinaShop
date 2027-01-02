const Stripe = require("stripe");

module.exports.config = { api: { bodyParser: false } };

async function readRawBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks);
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).send("Method not allowed");
  }

  const secretKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const supabaseUrl = (process.env.SUPABASE_URL || "https://csidbxzvbedsijwfuxye.supabase.co").replace(/\/$/, "");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!secretKey || !webhookSecret || !serviceKey) {
    console.error("Stripe webhook configuration is incomplete.");
    return res.status(503).send("Webhook not configured");
  }

  let event;
  try {
    const stripe = new Stripe(secretKey);
    const rawBody = await readRawBody(req);
    event = stripe.webhooks.constructEvent(rawBody, req.headers["stripe-signature"], webhookSecret);
  } catch (error) {
    console.error("Invalid Stripe webhook signature:", error.message);
    return res.status(400).send("Invalid signature");
  }

  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") {
    return res.status(200).json({ received: true, ignored: true });
  }

  try {
    const stripe = new Stripe(secretKey);
    const session = await stripe.checkout.sessions.retrieve(event.data.object.id);
    if (session.payment_status !== "paid") {
      return res.status(200).json({ received: true, unpaid: true });
    }
    const lineItems = await stripe.checkout.sessions.listLineItems(session.id, {
      limit: 100,
      expand: ["data.price.product"]
    });
    const details = session.customer_details || {};
    const shipping = session.shipping_details || {};
    const address = (shipping.address || details.address || {});
    const payload = {
      stripe_session_id: session.id,
      nom_client: shipping.name || details.name || null,
      email: details.email || session.customer_email || null,
      telephone: details.phone || null,
      adresse_livraison: address,
      articles: (lineItems.data || []).map(item => {
        const product = item.price && item.price.product && typeof item.price.product === "object"
          ? item.price.product
          : {};
        const metadata = product.metadata || {};
        return {
          description: item.description || "Article DinaShop",
          product_id: metadata.product_id || null,
          couleur: metadata.color || "",
          taille: metadata.size || "",
          quantity: item.quantity || 1,
          amount_total: item.amount_total || 0,
          currency: item.currency || session.currency || "eur"
        };
      }),
      montant_total: session.amount_total || 0,
      devise: session.currency || "eur",
      statut_paiement: session.payment_status,
      statut_commande: "À préparer"
    };

    const response = await fetch(supabaseUrl + "/rest/v1/commandes?on_conflict=stripe_session_id", {
      method: "POST",
      headers: {
        apikey: serviceKey,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal"
      },
      body: JSON.stringify(payload)
    });
    if (!response.ok) {
      const message = await response.text();
      console.error("Could not save DinaShop order:", response.status, message);
      return res.status(500).send("Could not save order");
    }
    return res.status(200).json({ received: true });
  } catch (error) {
    console.error("Stripe order processing failed:", error.message);
    return res.status(500).send("Webhook processing failed");
  }
};
