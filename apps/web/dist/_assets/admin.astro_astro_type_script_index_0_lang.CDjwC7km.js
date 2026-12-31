import{f as O,a as B,b as L,u as M,c as D,d as j,e as E}from"./api.DcwIAAXq.js";import{k as S,i as N,C,f as g,l as T,m as R,n as b}from"./store.qAEn_DCq.js";const I=["Order Placed","Processing","Shipped","Out for Delivery","Delivered","Cancelled"],h=[{label:"Tortoise Wayfarer",path:"/images/tortoise-wayfarer.png"},{label:"Black Aviator",path:"/images/black-aviator.png"},{label:"Round Gold",path:"/images/round-sunglasses.jpg"},{label:"Matte Square",path:"/images/square-sunglasses.jpg"}];let d=[],r=[],m={totalOrders:0,revenue:0,codCount:0,upiCount:0,pendingShip:0},f=!1,u="overview",w="",v="all",y="all",$="",p=null,x=null;function n(a){return String(a??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}async function U(){try{const a=C.apiUrl.replace(/\/v1\/?$/,"")+"/health";f=(await fetch(a)).ok}catch{f=!1}}function k(){m={totalOrders:r.length,revenue:r.reduce((a,e)=>a+Number(e.total||0),0),codCount:r.filter(a=>a.paymentMethod==="cod").length,upiCount:r.filter(a=>a.paymentMethod==="upi").length,pendingShip:r.filter(a=>!a.awb&&a.orderStatus!=="Cancelled").length}}async function A(){if(await U(),d=await O(),S()?.role==="admin")try{const e=await B();r=e.orders,m=e.summary;return}catch{}r=N(),k()}function q(){const a=["Order ID","Date","Customer","Mobile","City","Pincode","Payment","Payment Status","Order Status","Total INR","AWB"],e=r.map(l=>[l.id,new Date(l.createdAt).toLocaleDateString("en-IN"),l.customer?.name||"",l.customer?.mobile||"",l.address?.city||"",l.address?.pincode||"",(l.paymentMethod||"").toUpperCase(),l.paymentStatus||"",l.orderStatus||"",l.total||0,l.awb||""]),t=[a,...e].map(l=>l.map(P=>`"${String(P).replace(/"/g,'""')}"`).join(",")).join(`
`),s=new Blob([t],{type:"text/csv;charset=utf-8;"}),i=URL.createObjectURL(s),c=document.createElement("a");c.href=i,c.download=`aura-shades-orders-${new Date().toISOString().slice(0,10)}.csv`,c.click(),URL.revokeObjectURL(i)}function H(){const a=d.filter(s=>s.inStock&&Number(s.stockCount??0)<=15),e=d.filter(s=>!s.inStock||Number(s.stockCount??0)===0),t=r.slice(0,5);return`
        <div class="kpi-grid">
          <div class="kpi-card"><div class="kpi-label">Total Orders</div><div class="kpi-value">${m.totalOrders}</div></div>
          <div class="kpi-card"><div class="kpi-label">Total Revenue</div><div class="kpi-value">${g(m.revenue)}</div></div>
          <div class="kpi-card"><div class="kpi-label">COD / UPI Split</div><div class="kpi-value">${m.codCount} / ${m.upiCount}</div></div>
          <div class="kpi-card"><div class="kpi-label">Pending Dispatch</div><div class="kpi-value">${m.pendingShip}</div></div>
        </div>

        <div class="checkout-layout" style="padding-top:0;">
          <section class="panel">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;gap:8px;flex-wrap:wrap;">
              <h2 style="font-size:16px;font-weight:700;">Recent Orders</h2>
              <div style="display:flex;gap:8px;">
                <button type="button" class="btn btn-secondary btn-sm" id="export-csv-btn">Export CSV</button>
                <button type="button" class="btn btn-ghost btn-sm" data-atab="orders">View All</button>
              </div>
            </div>
            ${t.length===0?'<p class="text-sm text-muted">No orders yet. Place a test order from the storefront to see live metrics here.</p>':`
              <div style="display:flex;flex-direction:column;gap:8px;">
                ${t.map(s=>`
                  <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border);gap:8px;flex-wrap:wrap;">
                    <div>
                      <strong class="mono">${n(s.id)}</strong>
                      <span class="text-sm text-muted"> • ${n(s.customer?.name||"")}</span>
                    </div>
                    <div style="display:flex;align-items:center;gap:8px;">
                      <span class="tag ${s.paymentMethod==="cod"?"tag-cod":"tag-upi"}">${n((s.paymentMethod||"").toUpperCase())}</span>
                      <strong class="price">${g(s.total)}</strong>
                      <button type="button" class="btn btn-secondary btn-sm" data-view-order="${n(s.id)}">View</button>
                    </div>
                  </div>
                `).join("")}
              </div>`}
          </section>

          <section class="panel">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
              <h2 style="font-size:16px;font-weight:700;">Inventory Alerts</h2>
              <button type="button" class="btn btn-ghost btn-sm" data-atab="products">Manage</button>
            </div>
            <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;">
              <span class="tag tag-error">${e.length} Out of Stock</span>
              <span class="tag tag-upi">${a.length} Low Stock (≤15)</span>
              <span class="tag tag-wa">${d.length-e.length} Active</span>
            </div>
            ${e.length===0&&a.length===0?'<p class="text-sm text-muted">All products are well stocked.</p>':[...e,...a].slice(0,6).map(s=>`
                  <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);gap:8px;">
                    <span class="text-sm"><strong>${n(s.nameEn)}</strong></span>
                    <span class="tag ${!s.inStock||s.stockCount===0?"tag-error":"tag-upi"}">${!s.inStock||s.stockCount===0?"Out":`${s.stockCount} left`}</span>
                  </div>
                `).join("")}
          </section>
        </div>
      `}function z(){const a=w.trim().toLowerCase(),e=r.filter(t=>!(v!=="all"&&t.paymentMethod!==v||y!=="all"&&t.orderStatus!==y||a&&!`${t.id} ${t.customer?.name||""} ${t.customer?.mobile||""} ${t.address?.city||""}`.toLowerCase().includes(a)));return`
        <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:14px;">
          <input id="ord-search" class="input" style="flex:1;min-width:200px;" placeholder="Search by Order ID, name, mobile, city…" value="${n(w)}" />
          <select id="ord-pay" class="select" style="width:auto;min-width:130px;">
            <option value="all" ${v==="all"?"selected":""}>All Payments</option>
            <option value="upi" ${v==="upi"?"selected":""}>UPI / Card</option>
            <option value="cod" ${v==="cod"?"selected":""}>COD</option>
          </select>
          <select id="ord-status-f" class="select" style="width:auto;min-width:150px;">
            <option value="all" ${y==="all"?"selected":""}>All Statuses</option>
            ${I.map(t=>`<option value="${t}" ${y===t?"selected":""}>${t}</option>`).join("")}
          </select>
          <button type="button" class="btn btn-secondary btn-sm" id="export-csv-btn">Export CSV</button>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Order ID</th><th>Customer</th><th>Payment</th><th>Amount</th><th>Status</th><th>Dispatch</th><th></th></tr>
            </thead>
            <tbody>
              ${e.length===0?'<tr><td colspan="7" style="text-align:center;color:var(--ink-muted);padding:24px;">No matching orders found.</td></tr>':e.map(t=>`
                  <tr>
                    <td class="mono"><strong>${n(t.id)}</strong><div class="text-xs text-muted">${new Date(t.createdAt).toLocaleDateString("en-IN")}</div></td>
                    <td>${n(t.customer?.name||"")}<div class="text-xs text-muted">${n(t.customer?.mobile||"")} • ${n(t.address?.city||"")}</div></td>
                    <td><span class="tag ${t.paymentMethod==="cod"?"tag-cod":"tag-upi"}">${n((t.paymentMethod||"").toUpperCase())}</span><div class="text-xs text-muted" style="margin-top:2px;">${n(t.paymentStatus||"")}</div></td>
                    <td class="price"><strong>${g(t.total)}</strong></td>
                    <td>
                      <select class="select" style="min-height:36px;padding:4px 8px;font-size:12px;width:auto;" data-ord-status="${n(t.id)}">
                        ${I.map(s=>`<option value="${s}" ${t.orderStatus===s?"selected":""}>${s}</option>`).join("")}
                      </select>
                    </td>
                    <td>
                      ${t.awb?`<span class="tag tag-wa">${n(t.awb)}</span><div class="text-xs text-muted">${n(t.courier)}</div>`:`<button type="button" class="btn btn-secondary btn-sm" data-ship="${n(t.id)}">Ship</button>`}
                    </td>
                    <td><button type="button" class="btn btn-ghost btn-sm" data-view-order="${n(t.id)}">Details</button></td>
                  </tr>
                `).join("")}
            </tbody>
          </table>
        </div>
      `}function F(){const a=$.trim().toLowerCase(),e=d.filter(t=>a?`${t.nameEn} ${t.nameHi} ${t.shape} ${t.category} ${t.frameColorEn}`.toLowerCase().includes(a):!0);return`
        <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin-bottom:14px;">
          <input id="prod-search" class="input" style="flex:1;min-width:220px;max-width:420px;" placeholder="Search products by name, shape, colour…" value="${n($)}" />
          <button type="button" class="btn btn-primary btn-sm" id="add-prod-btn">+ Add Product</button>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Product</th><th>Category</th><th>Price / MRP</th><th>Stock</th><th>In Stock</th><th>Actions</th></tr>
            </thead>
            <tbody>
              ${e.length===0?'<tr><td colspan="6" style="text-align:center;color:var(--ink-muted);padding:24px;">No products match your search.</td></tr>':e.map(t=>`
                  <tr>
                    <td>
                      <div style="display:flex;align-items:center;gap:10px;">
                        <img src="${n(t.image)}" alt="" style="width:44px;height:44px;border-radius:8px;object-fit:cover;background:var(--surface-muted);flex-shrink:0;" />
                        <div><strong>${n(t.nameEn)}</strong><div class="text-xs text-muted">${n(t.nameHi)}</div></div>
                      </div>
                    </td>
                    <td>${n(t.shape)}</td>
                    <td class="price"><strong>${g(t.price)}</strong><div class="text-xs text-muted" style="text-decoration:line-through;">${g(t.mrp||t.price)}</div></td>
                    <td class="mono">${Number(t.stockCount??0)}</td>
                    <td>
                      <label class="switch">
                        <input type="checkbox" data-stock="${n(t.id)}" ${t.inStock?"checked":""} />
                        <span>${t.inStock?"On":"Off"}</span>
                      </label>
                    </td>
                    <td>
                      <div style="display:flex;gap:6px;">
                        <button type="button" class="btn btn-secondary btn-sm" data-edit-prod="${n(t.id)}">Edit</button>
                        <button type="button" class="btn btn-ghost btn-sm" style="color:var(--error);" data-del-prod="${n(t.id)}">Delete</button>
                      </div>
                    </td>
                  </tr>
                `).join("")}
            </tbody>
          </table>
        </div>
      `}function W(){const a=S();return`
        <div class="checkout-layout" style="padding-top:0;">
          <section class="panel" style="display:flex;flex-direction:column;gap:10px;">
            <h2 style="font-size:16px;font-weight:700;">System Status</h2>
            <div class="summary-row"><span>Node API (${n(C.apiUrl)})</span><span class="tag ${f?"tag-wa":"tag-error"}">${f?"Online":"Offline (Preview Mode)"}</span></div>
            <div class="summary-row"><span>Admin Session</span><span class="tag ${a?"tag-wa":"tag-neutral"}">${a?"Authenticated":"Not Signed In"}</span></div>
            <div class="summary-row"><span>Active Products</span><strong class="mono">${d.length}</strong></div>
            <div class="summary-row"><span>Orders Loaded</span><strong class="mono">${r.length}</strong></div>
          </section>

          <section class="panel" style="display:flex;flex-direction:column;gap:10px;">
            <h2 style="font-size:16px;font-weight:700;">Pending External Integrations</h2>
            <p class="text-xs text-muted">Deferred by request — safe mock adapters are active until live keys are added to <code>apps/api/.env</code>.</p>
            <div class="summary-row"><span>Razorpay (UPI / Cards)</span><span class="tag tag-neutral">Mock Mode</span></div>
            <div class="summary-row"><span>Shiprocket (Couriers / AWB)</span><span class="tag tag-neutral">Mock Mode</span></div>
            <div class="summary-row"><span>WhatsApp Business API</span><span class="tag tag-neutral">Mock Mode</span></div>
            <div class="summary-row"><span>SMS Gateway (OTP)</span><span class="tag tag-neutral">Mock Mode</span></div>
            <div class="summary-row"><span>Azure Blob Storage</span><span class="tag tag-neutral">Local /images</span></div>
          </section>
        </div>
      `}function G(){if(!p)return"";const a=p,e=!a.id;return`
        <div class="modal-wrap open" id="prod-modal" role="dialog" aria-modal="true">
          <div class="modal" style="width:min(620px,100%);">
            <div class="modal-head">
              <h2 class="font-display" style="font-size:20px;font-weight:700;">${e?"Add New Product":"Edit Product"}</h2>
              <button type="button" class="icon-btn" id="close-prod-modal" aria-label="Close">✕</button>
            </div>
            <form id="prod-form" style="display:flex;flex-direction:column;gap:12px;">
              <div class="form-grid cols-2">
                <div class="field"><label for="pf-name-en">Name (English) *</label><input id="pf-name-en" class="input" required value="${n(a.nameEn||"")}" /></div>
                <div class="field"><label for="pf-name-hi">Name (Hindi)</label><input id="pf-name-hi" class="input" value="${n(a.nameHi||"")}" /></div>
                <div class="field">
                  <label for="pf-cat">Category / Shape</label>
                  <select id="pf-cat" class="select">
                    ${["wayfarer","aviator","round","square"].map(t=>`<option value="${t}" ${(a.category||"wayfarer")===t?"selected":""}>${t[0].toUpperCase()+t.slice(1)}</option>`).join("")}
                  </select>
                </div>
                <div class="field"><label for="pf-stock">Stock Count</label><input id="pf-stock" type="number" min="0" class="input mono" value="${Number(a.stockCount??10)}" /></div>
                <div class="field"><label for="pf-price">Selling Price (₹) *</label><input id="pf-price" type="number" min="1" class="input mono" required value="${n(a.price??"")}" /></div>
                <div class="field"><label for="pf-mrp">MRP (₹)</label><input id="pf-mrp" type="number" min="1" class="input mono" value="${n(a.mrp??"")}" /></div>
                <div class="field"><label for="pf-color-en">Frame Colour (EN)</label><input id="pf-color-en" class="input" value="${n(a.frameColorEn||"Black")}" /></div>
                <div class="field"><label for="pf-color-hi">Frame Colour (HI)</label><input id="pf-color-hi" class="input" value="${n(a.frameColorHi||"ब्लैक")}" /></div>
              </div>

              <div class="field">
                <label for="pf-img">Product Image Path or URL</label>
                <input id="pf-img" class="input" value="${n(a.image||h[0].path)}" />
                <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;">
                  ${h.map(t=>`<button type="button" class="chip" style="min-height:30px;font-size:11px;padding:0 10px;" data-preset-img="${t.path}">${t.label}</button>`).join("")}
                </div>
              </div>

              <div style="display:flex;gap:16px;flex-wrap:wrap;">
                <label class="switch"><input id="pf-instock" type="checkbox" ${a.inStock!==!1?"checked":""} /><span>In Stock</span></label>
                <label class="switch"><input id="pf-cod" type="checkbox" ${a.codAvailable!==!1?"checked":""} /><span>COD Available</span></label>
                <label class="switch"><input id="pf-upi" type="checkbox" ${a.upiOffer!==!1?"checked":""} /><span>UPI Offer</span></label>
              </div>

              <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">
                <button type="button" class="btn btn-secondary" id="cancel-prod-modal">Cancel</button>
                <button type="submit" class="btn btn-primary">${e?"Create Product":"Save Changes"}</button>
              </div>
            </form>
          </div>
        </div>
      `}function V(){if(!x)return"";const a=x;return`
        <div class="modal-wrap open" id="order-modal" role="dialog" aria-modal="true">
          <div class="modal" style="width:min(560px,100%);">
            <div class="modal-head">
              <h2 class="font-display" style="font-size:20px;font-weight:700;">Order <span class="mono">${n(a.id)}</span></h2>
              <button type="button" class="icon-btn" id="close-order-modal" aria-label="Close">✕</button>
            </div>
            <div style="display:flex;flex-direction:column;gap:12px;">
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <span class="tag ${a.paymentMethod==="cod"?"tag-cod":"tag-upi"}">${n((a.paymentMethod||"").toUpperCase())}</span>
                <span class="tag tag-neutral">${n(a.orderStatus)}</span>
                ${a.awb?`<span class="tag tag-wa">AWB: ${n(a.awb)}</span>`:""}
              </div>
              <div class="panel" style="padding:12px;">
                <p class="text-xs text-muted" style="font-weight:700;margin-bottom:4px;">CUSTOMER & ADDRESS</p>
                <p class="text-sm"><strong>${n(a.customer?.name||"")}</strong> • ${n(a.customer?.mobile||"")}</p>
                <p class="text-sm text-muted">${n(a.address?.house||"")}, ${n(a.address?.city||"")}, ${n(a.address?.state||"")} – ${n(a.address?.pincode||"")}</p>
              </div>
              <div class="panel" style="padding:12px;">
                <p class="text-xs text-muted" style="font-weight:700;margin-bottom:6px;">ITEMS</p>
                ${(a.items||[]).map(e=>`
                  <div class="summary-row">
                    <span>${n(e.nameEn||e.productId)} × ${e.qty}</span>
                    <strong class="price">${g((e.price||0)*(e.qty||1))}</strong>
                  </div>
                `).join("")}
                <div class="summary-row summary-total"><span>Total</span><span class="price">${g(a.total)}</span></div>
              </div>
            </div>
          </div>
        </div>
      `}function o(){const a=document.getElementById("admin-root");if(!a)return;const e=S();a.innerHTML=`
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:16px;">
          <div>
            <h1 class="section-heading">Aura Shades Admin Portal</h1>
            <p class="text-xs text-muted">
              ${e?"Connected as Admin":"Preview Mode"} •
              <span style="color:${f?"var(--whatsapp)":"var(--error)"};">${f?"Node API Online":"Node API Offline"}</span>
            </p>
          </div>
          ${e?'<button type="button" id="admin-logout" class="btn btn-secondary btn-sm">Sign Out</button>':""}
        </div>

        ${e?"":`
          <form id="admin-login-form" class="panel" style="margin-bottom:20px;display:flex;flex-wrap:wrap;gap:10px;align-items:end;">
            <div class="field" style="flex:1;min-width:180px;"><label for="ae">Admin Email</label><input id="ae" class="input" value="owner@aurashades.in" /></div>
            <div class="field" style="flex:1;min-width:180px;">
              <label for="ap">Password</label>
              <div style="position:relative;">
                <input id="ap" type="password" class="input" placeholder="Enter admin password" style="padding-right:44px;" />
                <button id="ap-toggle" type="button" aria-label="Show password" aria-pressed="false" style="position:absolute;right:10px;top:50%;transform:translateY(-50%);border:0;background:transparent;color:var(--muted);padding:4px;cursor:pointer;">
                  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12Z"/><circle cx="12" cy="12" r="3"/></svg>
                </button>
              </div>
            </div>
            <button type="submit" class="btn btn-primary">Sign In to API</button>
          </form>
        `}

        <div class="tab-bar">
          <button type="button" class="tab-btn ${u==="overview"?"active":""}" data-atab="overview">Dashboard</button>
          <button type="button" class="tab-btn ${u==="orders"?"active":""}" data-atab="orders">Orders (${r.length})</button>
          <button type="button" class="tab-btn ${u==="products"?"active":""}" data-atab="products">Products (${d.length})</button>
          <button type="button" class="tab-btn ${u==="settings"?"active":""}" data-atab="settings">Settings</button>
        </div>

        ${u==="overview"?H():""}
        ${u==="orders"?z():""}
        ${u==="products"?F():""}
        ${u==="settings"?W():""}

        ${G()}
        ${V()}
      `,Z(a)}function Z(a){document.getElementById("ap-toggle")?.addEventListener("click",()=>{const e=document.getElementById("ap"),t=document.getElementById("ap-toggle");if(!e||!t)return;const s=e.type==="password";e.type=s?"text":"password",t.setAttribute("aria-label",s?"Hide password":"Show password"),t.setAttribute("aria-pressed",String(s)),t.innerHTML=s?'<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 3 18 18"/><path d="M10.58 10.58a2 2 0 0 0 2.83 2.83"/><path d="M9.88 5.09A10.43 10.43 0 0 1 12 4c7 0 11 8 11 8a13.16 13.16 0 0 1-3.22 4.26"/><path d="M6.61 6.61A13.52 13.52 0 0 0 1 12s4 8 11 8a10.34 10.34 0 0 0 5.39-1.61"/></svg>':'<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12Z"/><circle cx="12" cy="12" r="3"/></svg>'}),document.getElementById("admin-logout")?.addEventListener("click",()=>{T(),o()}),document.getElementById("admin-login-form")?.addEventListener("submit",async e=>{e.preventDefault();try{const t=document.getElementById("ae").value.trim(),s=document.getElementById("ap").value,i=await L(t,s);R(i.token,i.user.role),await A(),o(),window.asToast("Signed in to live Node API")}catch(t){window.asToast(t.message||"Login failed")}}),a.querySelectorAll("[data-atab]").forEach(e=>e.addEventListener("click",()=>{u=e.dataset.atab,o()})),document.getElementById("export-csv-btn")?.addEventListener("click",q),document.getElementById("ord-search")?.addEventListener("input",e=>{w=e.target.value;const t=e.target.selectionStart||0;o();const s=document.getElementById("ord-search");s&&(s.focus(),s.setSelectionRange(t,t))}),document.getElementById("ord-pay")?.addEventListener("change",e=>{v=e.target.value,o()}),document.getElementById("ord-status-f")?.addEventListener("change",e=>{y=e.target.value,o()}),a.querySelectorAll("[data-ord-status]").forEach(e=>e.addEventListener("change",async()=>{const t=e.dataset.ordStatus,s=e.value,i=r.find(c=>c.id===t);i&&(i.orderStatus=s);try{await M(t,s),window.asToast(`Order ${t} → ${s}`)}catch{window.asToast("Status updated locally (sign in for API sync)")}k(),o()})),a.querySelectorAll("[data-ship]").forEach(e=>e.addEventListener("click",async()=>{const t=e.dataset.ship;try{const s=await D(t),i=r.findIndex(c=>c.id===t);i>=0&&(r[i]=s.order),k(),window.asToast(`Shipment created: ${s.order.awb}`)}catch(s){window.asToast(s.message||"Sign in as Admin to create shipments")}o()})),a.querySelectorAll("[data-view-order]").forEach(e=>e.addEventListener("click",()=>{const t=e.dataset.viewOrder;x=r.find(s=>s.id===t)||null,o()})),document.getElementById("close-order-modal")?.addEventListener("click",()=>{x=null,o()}),document.getElementById("prod-search")?.addEventListener("input",e=>{$=e.target.value;const t=e.target.selectionStart||0;o();const s=document.getElementById("prod-search");s&&(s.focus(),s.setSelectionRange(t,t))}),document.getElementById("add-prod-btn")?.addEventListener("click",()=>{p={category:"wayfarer",stockCount:15,inStock:!0,codAvailable:!0,upiOffer:!0,image:h[0].path},o()}),a.querySelectorAll("[data-edit-prod]").forEach(e=>e.addEventListener("click",()=>{const t=e.dataset.editProd;p={...d.find(s=>s.id===t)},o()})),a.querySelectorAll("[data-del-prod]").forEach(e=>e.addEventListener("click",async()=>{const t=e.dataset.delProd,s=d.find(i=>i.id===t);if(confirm(`Delete "${s?.nameEn||t}"? This cannot be undone.`)){d=d.filter(i=>i.id!==t),b(d);try{await j(t),window.asToast("Product deleted")}catch{window.asToast("Deleted locally (sign in for API sync)")}o()}})),a.querySelectorAll("[data-stock]").forEach(e=>e.addEventListener("change",async()=>{const t=e.dataset.stock,s=e.checked,i=d.find(c=>c.id===t);i&&(i.inStock=s),b(d);try{await E({id:t,inStock:s}),window.asToast("Stock updated in API")}catch{window.asToast("Stock toggled (local preview)")}o()})),document.getElementById("close-prod-modal")?.addEventListener("click",()=>{p=null,o()}),document.getElementById("cancel-prod-modal")?.addEventListener("click",()=>{p=null,o()}),a.querySelectorAll("[data-preset-img]").forEach(e=>e.addEventListener("click",()=>{const t=document.getElementById("pf-img");t&&(t.value=e.dataset.presetImg)})),document.getElementById("prod-form")?.addEventListener("submit",async e=>{e.preventDefault();const t=document.getElementById("pf-cat").value,s={...p?.id?{id:p.id}:{},nameEn:document.getElementById("pf-name-en").value.trim(),nameHi:document.getElementById("pf-name-hi").value.trim(),category:t,shape:t[0].toUpperCase()+t.slice(1),price:Number(document.getElementById("pf-price").value),mrp:Number(document.getElementById("pf-mrp").value||document.getElementById("pf-price").value),stockCount:Number(document.getElementById("pf-stock").value||0),frameColorEn:document.getElementById("pf-color-en").value.trim(),frameColorHi:document.getElementById("pf-color-hi").value.trim(),image:document.getElementById("pf-img").value.trim()||h[0].path,inStock:document.getElementById("pf-instock").checked,codAvailable:document.getElementById("pf-cod").checked,upiOffer:document.getElementById("pf-upi").checked};try{const i=await E(s),c=d.findIndex(l=>l.id===i.product.id);c>=0?d[c]=i.product:d.unshift(i.product),b(d),window.asToast(s.id?"Product updated in API":"Product created in API")}catch{const i={...s,id:s.id||`as-${Date.now().toString().slice(-6)}`,variants:p?.variants||[{id:"v1",labelEn:s.frameColorEn||"Default",labelHi:s.frameColorHi||"डिफ़ॉल्ट",hex:"#1F1B17",image:s.image}],gallery:[s.image]},c=d.findIndex(l=>l.id===i.id);c>=0?d[c]=i:d.unshift(i),b(d),window.asToast("Saved locally (sign in for API sync)")}p=null,o()})}(async()=>(await A(),o()))();
