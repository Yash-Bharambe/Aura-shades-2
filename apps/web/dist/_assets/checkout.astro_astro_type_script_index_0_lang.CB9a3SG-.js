import{f as P,g as C,s as O,h as k}from"./api.DcwIAAXq.js";import{h as D,b as E,g as x,d as $,f as l,C as I,p as T,s as L,q}from"./store.qAEn_DCq.js";import{l as S}from"./i18n.B3zmRutW.js";const z=new URLSearchParams(window.location.search),b=D();let g=[],s=z.get("pay")==="cod"?"cod":"upi",e={name:b?.name||"",mobile:b?.mobile||"",pincode:"",city:"",state:"",address:""},y="",d=null,a=null;function r(){const n=document.getElementById("checkout-root");if(!n)return;const f=E();if(a){n.innerHTML=`
          <div style="max-width:600px;margin:32px auto 0;">
            <div class="panel" style="text-align:center;display:flex;flex-direction:column;align-items:center;gap:14px;">
              <div style="width:52px;height:52px;border-radius:9999px;background:var(--whatsapp-bg);color:var(--whatsapp);display:flex;align-items:center;justify-content:center;font-size:24px;">✓</div>
              <h1 class="font-display" style="font-size:26px;font-weight:700;">Order Confirmed</h1>
              <p class="text-muted text-sm">Order ID: <strong class="mono" style="color:var(--ink);">${a.id}</strong></p>
              <div style="width:100%;text-align:left;border-top:1px solid var(--border);padding-top:12px;">
                <div class="summary-row"><span>Payment</span><strong>${a.paymentMethod==="cod"?"Cash on Delivery":"UPI / Card (Razorpay)"}</strong></div>
                <div class="summary-row"><span>Total</span><strong class="price">${l(a.total)}</strong></div>
                <p class="text-xs text-muted" style="margin-top:8px;">${a.customer.name} • ${a.customer.mobile}<br/>${a.address.house}, ${a.address.city}, ${a.address.state} – ${a.address.pincode}</p>
              </div>
              <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;">
                <a href="/account?tab=orders" class="btn btn-primary">Track Order</a>
                <a href="${q(`Hi Aura Shades, update on order ${a.id}?`)}" target="_blank" rel="noopener" class="btn btn-whatsapp">Chat on WhatsApp</a>
              </div>
            </div>
          </div>
        `;return}const v=x(),{lines:c,delivery:p,upiDiscount:m,total:u}=$(v,g,s);if(c.length===0){n.innerHTML='<div class="empty-state" style="max-width:520px;margin:40px auto;"><p class="font-display" style="font-size:18px;font-weight:700;">Your cart is empty</p><a href="/#catalogue" class="btn btn-primary">Shop Sunglasses</a></div>';return}n.innerHTML=`
        <h1 class="section-heading" style="padding-top:24px;">Quick Checkout</h1>
        <div class="checkout-layout">
          <form id="chk-form" class="panel" style="display:flex;flex-direction:column;gap:16px;">
            ${y?`<div class="tag tag-error" style="padding:10px 12px;font-size:13px;">${y}</div>`:""}
            <div class="form-grid cols-2">
              <div class="field"><label for="fn">Full Name</label><input id="fn" class="input" required value="${e.name}" /></div>
              <div class="field"><label for="fm">10-Digit Mobile</label><input id="fm" class="input" maxlength="10" inputmode="numeric" required value="${e.mobile}" /></div>
              <div class="field"><label for="fp">Pincode</label><input id="fp" class="input" maxlength="6" inputmode="numeric" required value="${e.pincode}" /></div>
              <div class="field"><label for="fc">City / Town</label><input id="fc" class="input" required value="${e.city}" /></div>
            </div>
            <div class="form-grid">
              <div class="field"><label for="fs">State</label><input id="fs" class="input" required value="${e.state}" /></div>
              <div class="field"><label for="fa">House / Street / Landmark</label><input id="fa" class="input" required value="${e.address}" /></div>
            </div>

            <div style="display:flex;flex-direction:column;gap:10px;">
              <label class="pay-option ${s==="upi"?"active":""}">
                <input type="radio" name="pay" value="upi" ${s==="upi"?"checked":""} />
                <div><strong>UPI / Cards (Razorpay)</strong> <span class="tag tag-upi">−${l(I.upiDiscount)}</span><p class="text-xs text-muted">Google Pay, PhonePe, Paytm, Cards</p></div>
              </label>
              <label class="pay-option ${s==="cod"?"active":""}">
                <input type="radio" name="pay" value="cod" ${s==="cod"?"checked":""} />
                <div><strong>Cash on Delivery (COD)</strong> <span class="tag tag-cod">COD</span><p class="text-xs text-muted">Pay cash on delivery after quick OTP verification.</p></div>
              </label>
            </div>

            <button type="submit" class="btn ${s==="cod"?"btn-cod":"btn-primary"} btn-block">
              ${s==="cod"?"Place COD Order":"Pay Securely"} • ${l(u)}
            </button>
          </form>

          <aside class="panel">
            <h2 style="font-size:16px;font-weight:700;margin-bottom:10px;">Order Summary</h2>
            ${c.map(t=>`<div class="summary-row"><span>${S(t.product,"name",f)} × ${t.qty}</span><span class="price">${l(t.lineTotal)}</span></div>`).join("")}
            <div class="summary-row"><span>Delivery</span><span class="price">${p===0?"Free":l(p)}</span></div>
            ${m>0?`<div class="summary-row" style="color:var(--upi-ink);"><span>UPI Discount</span><span class="price">−${l(m)}</span></div>`:""}
            <div class="summary-row summary-total"><span>Total Payable</span><span class="price">${l(u)}</span></div>
          </aside>
        </div>

        ${d?`
          <div class="modal-wrap open" id="otp-modal">
            <div class="modal">
              <div class="modal-head"><h2 class="font-display" style="font-size:18px;font-weight:700;">Verify COD Order</h2><button type="button" class="icon-btn" id="otp-close">✕</button></div>
              <p class="text-sm text-muted">Enter the 4-digit OTP to confirm your order.</p>
              <p style="margin:10px 0;">Demo OTP: <strong class="tag tag-upi mono">${d}</strong></p>
              <form id="otp-form" style="display:flex;flex-direction:column;gap:10px;">
                <input id="otp-val" class="input mono" maxlength="4" inputmode="numeric" placeholder="4-digit OTP" />
                <button type="submit" class="btn btn-cod btn-block">Verify & Place Order</button>
              </form>
            </div>
          </div>
        `:""}
      `;const i=(t,o)=>{document.getElementById(t)?.addEventListener("input",w=>{e[o]=w.target.value})};i("fn","name"),i("fm","mobile"),i("fc","city"),i("fs","state"),i("fa","address"),document.getElementById("fp")?.addEventListener("input",async t=>{if(e.pincode=t.target.value,/^\d{6}$/.test(e.pincode)){const o=await C(e.pincode);o.city&&(e.city=o.city,e.state=o.state||"",document.getElementById("fc").value=e.city,document.getElementById("fs").value=e.state)}}),n.querySelectorAll('input[name="pay"]').forEach(t=>t.addEventListener("change",()=>{s=t.value,r()})),document.getElementById("chk-form")?.addEventListener("submit",async t=>{if(t.preventDefault(),e.name.trim().length<2||!/^[6-9]\d{9}$/.test(e.mobile.trim())||!/^\d{6}$/.test(e.pincode.trim())||!e.address.trim()){y="Please fill all delivery fields with a valid 10-digit mobile and 6-digit pincode.",r();return}y="",s==="cod"?(d=(await O(e.mobile)).demoCode||"1234",r()):await h("Payment Successful (Demo)")}),document.getElementById("otp-close")?.addEventListener("click",()=>{d=null,r()}),document.getElementById("otp-form")?.addEventListener("submit",async t=>{t.preventDefault(),document.getElementById("otp-val").value.trim()===d?await h("COD Verified (Pending Collection)"):window.asToast("Incorrect OTP")})}async function h(n){const f=x(),{lines:v,subtotal:c,delivery:p,upiDiscount:m,total:u}=$(f,g,s),{order:i}=await k({customer:{name:e.name.trim(),mobile:e.mobile.trim()},address:{house:e.address.trim(),city:e.city.trim(),state:e.state.trim(),pincode:e.pincode.trim()},items:v.map(t=>({productId:t.product.id,variantLabel:t.variant.labelEn,qty:t.qty})),paymentMethod:s,paymentStatus:n,subtotal:c,delivery:p,upiDiscount:m,total:u});T(i),L([]),d=null,a=i,r()}(async()=>(g=await P(),r()))();
