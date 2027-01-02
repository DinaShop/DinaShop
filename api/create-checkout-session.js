const Stripe = require("stripe");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Méthode non autorisée." });
  }

  const secretKey = process.env.STRIPE_SECRET_KEY;
  const supabaseUrl = (process.env.SUPABASE_URL || "https://csidbxzvbedsijwfuxye.supabase.co").replace(/\/$/, "");
  const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY || "sb_publishable_6FIiWbJ_s1aFul28NKsk_Q_XoC5u_8Y";
  const siteUrl = (process.env.SITE_URL || "").replace(/\/$/, "");

  if (!secretKey || !supabaseUrl || !supabaseKey || !siteUrl) {
    return res.status(503).json({
      error: "Le paiement n'est pas encore configuré par la boutique."
    });
  }

  const origin = req.headers.origin;
  if (origin && origin !== siteUrl) {
    return res.status(403).json({ error: "Origine non autorisée." });
  }

  let items;
  try {
    items = req.body && req.body.items;
    if (typeof items === "string") items = JSON.parse(items);
  } catch {
    return res.status(400).json({ error: "Panier invalide." });
  }

  if (!Array.isArray(items) || items.length === 0 || items.length > 20) {
    return res.status(400).json({ error: "Le panier est vide ou invalide." });
  }

  const selections = [];
  for (const item of items) {
    const id = item && String(item.productId || "");
    const quantity = Number(item && item.quantity);
    if (!/^[0-9a-f-]{36}$/i.test(id) || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
      return res.status(400).json({ error: "Article ou quantité non autorisé." });
    }
    selections.push({ id, quantity, color: String(item.color || ""), size: String(item.size || "") });
  }

  try {
    const ids = [...new Set(selections.map((item) => item.id))];
    const query = ids.map((id) => '"' + id + '"').join(",");
    const response = await fetch(
      supabaseUrl + "/rest/v1/produits?id=in.(" + encodeURIComponent(query) + ")&actif=eq.true&select=id,nom,prix,couleurs,tailles",
      { headers: { apikey: supabaseKey, Authorization: "Bearer " + supabaseKey } }
    );
    if (!response.ok) {
      console.error("Supabase product lookup failed:", response.status);
      return res.status(502).json({ error: "Impossible de vérifier les articles. Réessaie dans un instant." });
    }
    const products = await response.json();
    if (!Array.isArray(products) || products.length !== ids.length) {
      return res.status(400).json({ error: "Un article du panier n'est plus disponible." });
    }

    const productsById = new Map(products.map((product) => [String(product.id), product]));
    const lineItems = selections.map((selection) => {
      const product = productsById.get(selection.id);
      const colors = Array.isArray(product.couleurs) ? product.couleurs : [];
      const sizes = Array.isArray(product.tailles) ? product.tailles : [];
      if ((colors.length && !colors.includes(selection.color)) ||
          (sizes.length && !sizes.includes(selection.size))) {
        throw new Error("La couleur ou la taille sélectionnée n’est plus disponible.");
      }
      const amount = Math.round(Number(product.prix) * 100);
      if (!Number.isSafeInteger(amount) || amount < 50 || amount > 99999999) {
        throw new Error("Prix invalide pour un article.");
      }
      return {
        quantity: selection.quantity,
        price_data: {
          currency: "eur",
          unit_amount: amount,
          product_data: {
            name: (String(product.nom || "Article DinaShop") +
              " — " + [selection.color, selection.size].filter(Boolean).join(" / ")).slice(0, 250),
            metadata: {
              product_id: selection.id,
              color: selection.color.slice(0, 200),
              size: selection.size.slice(0, 100)
            }
          }
        }
      };
    });

    const stripe = new Stripe(secretKey);
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: lineItems,
      success_url: siteUrl + "/?paiement=succes&session_id={CHECKOUT_SESSION_ID}",
      cancel_url: siteUrl + "/?paiement=annule",
      billing_address_collection: "required",
      shipping_address_collection: { allowed_countries: ["FR"] }
    });
    return res.status(200).json({ url: session.url });
  } catch (error) {
    console.error("Stripe Checkout error:", error.message);
    return res.status(500).json({ error: "Impossible de créer le paiement pour le moment." });
  }
};
