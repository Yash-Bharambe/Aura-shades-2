import{f as k,g as E}from"./api.DcwIAAXq.js";import{b as S,c as I,f as v,t as L,o as b}from"./store.qAEn_DCq.js";import{l as o,t as n}from"./i18n.B3zmRutW.js";const B=new URLSearchParams(window.location.search),C=B.get("id");let t=null,x=[],p="v1",c="",h="",w=!0,u=!1;function $(){const a=document.getElementById("sticky-pdp-bar"),e=document.getElementById("buy-now"),y=document.getElementById("pdp-reviews");if(!a||!e)return;const l=e.getBoundingClientRect(),s=l.top<window.innerHeight&&l.bottom>0,f=y?y.getBoundingClientRect().bottom<=window.innerHeight*.35:!1,m=!s&&!f;a.hidden=!m,document.body.classList.toggle("has-sticky-bar",m)}function r(){const a=document.getElementById("pdp-root");if(!a||!t)return;const e=S(),y=t.variants.find(i=>i.id===p)||t.variants[0],l=t.gallery?.length?t.gallery:[t.image];c||(c=y.image||l[0]);const s=o(t,"name",e),f=I().includes(t.id),m=t.mrp>t.price?Math.round((t.mrp-t.price)/t.mrp*100):0;a.innerHTML=`
        <nav class="breadcrumb"><a href="/">Home</a><span>/</span><a href="/catalog">Shop</a><span>/</span><strong style="color:var(--ink);">${s}</strong></nav>
        <div class="pdp-layout">
          <div>
            <div class="gallery-main" id="zoom-open"><img src="${c}" alt="${s}" /></div>
            ${l.length>1?`<div class="gallery-thumbs">${l.map(i=>`<button type="button" class="gallery-thumb ${c===i?"active":""}" data-img="${i}"><img src="${i}" alt="${s}" /></button>`).join("")}</div>`:""}
          </div>
          <div class="pdp-info">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
              <h1 class="font-display" style="font-size:clamp(24px,3.5vw,32px);font-weight:700;line-height:1.2;">${s}</h1>
              <button type="button" class="icon-btn" id="pdp-wish" style="border:1px solid var(--border);">${f?"♥":"♡"}</button>
            </div>
            <p class="text-muted text-sm">${t.shape} • ${t.uvRating} • ${o(t,"fit",e)}</p>

            <div class="pdp-price-box">
              <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;">
                <span class="pdp-price">${v(t.price)}</span>
                ${t.mrp>t.price?`<span class="card-mrp">${v(t.mrp)}</span>`:""}
                ${m>0?`<span class="tag tag-upi">${m}% OFF</span>`:""}
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <span class="tag tag-upi">Save ₹30 on UPI</span>
                <span class="tag tag-cod">Cash on Delivery</span>
              </div>
            </div>

            <div class="pdp-actions">
              <button type="button" id="add-bag" class="btn btn-secondary" ${t.inStock?"":"disabled"}>
                ${e==="hi"?"कार्ट में जोड़ें":"Add to Cart"}
              </button>
              <button type="button" id="buy-now" class="btn btn-primary" ${t.inStock?"":"disabled"}>
                ${t.inStock?n(e,"buyNow"):n(e,"outOfStock")}
              </button>
            </div>

            <div class="panel" style="padding:16px;">
              <p style="font-size:14px;font-weight:700;margin-bottom:8px;">Check Delivery & COD</p>
              <form id="pin-form" class="pincode-box">
                <input id="pin-val" class="input" maxlength="6" inputmode="numeric" placeholder="Enter 6-digit pincode" />
                <button type="submit" class="btn btn-secondary">Check</button>
              </form>
              ${h?`<p class="text-sm" style="margin-top:8px;color:${w?"var(--whatsapp)":"var(--error)"};">${h}</p>`:""}
            </div>

            <div class="panel" style="padding:16px;">
              <button type="button" id="details-toggle" class="footer-acc-btn" aria-expanded="${u}" style="min-height:28px;text-transform:none;letter-spacing:0;font-size:15px;">
                <span>${e==="hi"?"प्रोडक्ट विवरण":"Product Details"}</span>
                <span class="footer-acc-icon" aria-hidden="true">${u?"−":"+"}</span>
              </button>
              <div id="details-body" ${u?"":"hidden"} style="margin-top:10px;">
                <table class="specs-table">
                  <tr><th>Shape</th><td>${t.shape}</td></tr>
                  <tr><th>Frame Colour</th><td>${o(t,"frameColor",e)}</td></tr>
                  <tr><th>Lens</th><td>${o(t,"lensColor",e)}</td></tr>
                  <tr><th>UV Rating</th><td>${t.uvRating}</td></tr>
                  <tr><th>Fit</th><td>${o(t,"fit",e)}</td></tr>
                </table>
              </div>
            </div>
          </div>
        </div>

        <section id="pdp-reviews" style="margin-top:32px;">
          <div class="panel">
            <h2 class="section-heading" style="margin-bottom:8px;">${n(e,"reviewsTitle")}</h2>
            <p class="text-muted text-sm">${n(e,"noReviewsYet")}</p>
          </div>
        </section>

        <section style="margin-top:32px;">
          <h2 class="section-heading" style="margin-bottom:14px;">You may also like</h2>
          <div class="product-grid">
            ${x.map(i=>`
              <article class="product-card">
                <a href="/product?id=${encodeURIComponent(i.id)}" class="card-media">
                  <img src="${i.image}" alt="${o(i,"name",e)}" loading="lazy"/>
                </a>
                <div class="card-body">
                  <a href="/product?id=${encodeURIComponent(i.id)}" class="card-title">${o(i,"name",e)}</a>
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:auto;padding-top:4px;">
                    <span class="card-price">${v(i.price)}</span>
                    <button type="button" class="btn btn-primary btn-sm" style="min-height:36px;padding:0 12px;font-size:12px;" data-related-buy="${i.id}" ${i.inStock?"":"disabled"}>
                      ${i.inStock?n(e,"buyNow"):n(e,"outOfStock")}
                    </button>
                  </div>
                </div>
              </article>
            `).join("")}
          </div>
        </section>

        <div id="sticky-pdp-bar" class="sticky-pdp-bar" role="region" aria-label="Quick purchase bar" hidden>
          <div class="sticky-pdp-inner">
            <div style="min-width:0;">
              <div style="font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${s}</div>
              <div class="price" style="font-size:17px;font-weight:700;">${v(t.price)}</div>
            </div>
            <button type="button" id="sticky-buy" class="btn btn-primary sticky-pdp-btn" ${t.inStock?"":"disabled"}>
              ${t.inStock?n(e,"buyNow"):n(e,"outOfStock")}
            </button>
          </div>
        </div>
      `,a.querySelectorAll("[data-img]").forEach(i=>i.addEventListener("click",()=>{c=i.dataset.img;const g=t.variants.find(d=>d.image===c);g&&(p=g.id),r()})),document.getElementById("details-toggle")?.addEventListener("click",()=>{u=!u,r()}),document.getElementById("pdp-wish")?.addEventListener("click",()=>{L(t.id),r()}),document.getElementById("add-bag")?.addEventListener("click",()=>{b(t.id,p,1),window.asOpenCart()}),document.getElementById("buy-now")?.addEventListener("click",()=>{b(t.id,p,1),window.location.href="/checkout?pay=upi"}),document.getElementById("sticky-buy")?.addEventListener("click",()=>{b(t.id,p,1),window.location.href="/checkout?pay=upi"}),a.querySelectorAll("[data-related-buy]").forEach(i=>i.addEventListener("click",()=>{b(i.dataset.relatedBuy,"v1",1),window.location.href="/checkout?pay=upi"})),document.getElementById("pin-form")?.addEventListener("submit",async i=>{i.preventDefault();const g=document.getElementById("pin-val").value.trim(),d=await E(g);d.valid?(w=!0,h=`Estimated delivery${d.city?` to ${d.city}, ${d.state}`:""}: ${d.days} • COD available.`):(w=!1,h="Please enter a valid 6-digit pincode."),r()}),$()}window.addEventListener("scroll",$,{passive:!0});window.addEventListener("resize",$,{passive:!0});window.addEventListener("as:lang",r);(async()=>{const a=await k();t=a.find(e=>e.id===C)||a[0],x=a.filter(e=>e.id!==t?.id).slice(0,4),p=t.variants[0]?.id||"v1",r()})();
