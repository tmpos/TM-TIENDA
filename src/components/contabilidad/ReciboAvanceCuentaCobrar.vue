<script setup lang="ts">
import { useToast } from 'primevue/usetoast'
import Toast from 'primevue/toast'

const toast = useToast()
let numeroReciboGlobal = 1

function formatCurrency(n: number): string {
  return Number(n || 0).toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function formatFecha(fechaStr: string): string {
  if (!fechaStr) return ''
  const d = new Date(fechaStr)
  if (isNaN(d.getTime())) return fechaStr
  const mes = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'][d.getMonth()]
  return `${String(d.getDate()).padStart(2, '0')}/${mes}/${d.getFullYear()}`
}

function numeroALetras(num: number): string {
  const unidades = ['', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE']
  const decenas = ['', 'DIEZ', 'VEINTE', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA']
  const especiales = ['ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISEIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE']
  const centenas = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS']

  if (num === 0) return 'CERO'
  if (num === 100) return 'CIEN'

  const entero = Math.floor(num)
  const decimal = Math.round((num - entero) * 100)

  let letras = ''

  if (entero >= 1000000) {
    const millones = Math.floor(entero / 1000000)
    if (millones === 1) letras += 'UN MILLON '
    else letras += numeroALetras(millones) + ' MILLONES '
  }

  const resto = entero % 1000000
  if (resto >= 1000) {
    const miles = Math.floor(resto / 1000)
    if (miles === 1) letras += 'MIL '
    else letras += numeroALetras(miles) + ' MIL '
  }

  const resto2 = resto % 1000
  if (resto2 >= 100) {
    const c = Math.floor(resto2 / 100)
    letras += centenas[c] + ' '
  }

  const resto3 = resto2 % 100
  if (resto3 >= 11 && resto3 <= 19) {
    letras += especiales[resto3 - 11] + ' '
  } else {
    const d = Math.floor(resto3 / 10)
    const u = resto3 % 10
    if (d > 0) {
      if (d === 2 && u > 0) letras += 'VEINTI' + unidades[u].toLowerCase() + ' '
      else {
        letras += decenas[d]
        if (u > 0) letras += ' Y ' + unidades[u]
        letras += ' '
      }
    } else if (u > 0) {
      letras += unidades[u] + ' '
    }
  }

  letras = letras.trim()
  if (decimal > 0) {
    letras += ` CON ${String(decimal).padStart(2, '0')}/100`
  } else {
    letras += ' CON 00/100'
  }

  return letras
}

async function generarRecibo(cuenta: any, montoAbonado: number, pagoEspecifico?: any) {
  try {
    let empresa: any = {}
    try {
      const res = await window.db.getAll('empresa')
      if (res.success && res.data?.length) empresa = res.data[0]
    } catch {}

    let cliente: any = {}
    if (cuenta.cod_cliente) {
      try {
        const res = await window.db.getAll('clientes')
        if (res.success && res.data) {
          cliente = res.data.find((c: any) => String(c.id) === String(cuenta.cod_cliente) || String(c.codigo) === String(cuenta.cod_cliente)) || {}
        }
      } catch {}
    }

    let factura: any = null
    let productos: any[] = []
    try {
      const res = await window.db.getAll('facturas')
      if (res.success && res.data) {
        factura = res.data.find((f: any) => f.no_factura === cuenta.no_factura) || null
        if (factura) {
          try {
            const prods = typeof factura.productos === 'string' ? JSON.parse(factura.productos) : factura.productos
            productos = Array.isArray(prods) ? prods : []
          } catch { productos = [] }
        }
      }
    } catch {}

    let pagos: any[] = []
    try {
      pagos = JSON.parse(cuenta.pagos || '[]')
      if (!Array.isArray(pagos)) pagos = []
    } catch { pagos = [] }

    let usuario = localStorage.getItem('user_name') || ''

    const ahora = new Date()
    const fechaImpresion = `${String(ahora.getDate()).padStart(2, '0')}/${String(ahora.getMonth() + 1).padStart(2, '0')}/${ahora.getFullYear()}`
    const horaImpresion = `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`
    const noRecibo = `${String(numeroReciboGlobal++).padStart(6, '0')}-${ahora.getFullYear()}`

    const totalEfectivoContrato = (cuenta.total || 0) + (cuenta.interes || 0)
    let totalAbonadoAntes: number
    if (pagoEspecifico) {
      const pagoIndex = pagos.findIndex(p => p.nopago === pagoEspecifico.nopago)
      totalAbonadoAntes = pagoIndex >= 0
        ? pagos.slice(0, pagoIndex).reduce((sum, p) => sum + (Number(p.cantidad) || 0), 0)
        : (cuenta.abonado || 0) - montoAbonado
    } else {
      totalAbonadoAntes = (cuenta.abonado || 0) - montoAbonado
    }
    const totalAbonadoDespues = cuenta.abonado || 0
    const balancePendiente = cuenta.saldo || 0
    const porcentajePagado = totalEfectivoContrato > 0 ? ((totalAbonadoDespues / totalEfectivoContrato) * 100) : 0
    const cuotasPagadas = pagos.length

    const logo = String(empresa?.logoprinter || empresa?.logo || '').trim()
    const moneda = empresa?.moneda || 'RD$'
    const nopagoEspecifico = pagoEspecifico?.nopago

    const movimientosHtml = movimientosHTML(cuenta, pagos, montoAbonado, fechaImpresion, moneda, nopagoEspecifico)
    const productosHtml = productosHTML(productos, moneda)

    const html = buildReciboHtml({
      empresa, logo, noRecibo, fechaImpresion, horaImpresion, usuario,
      cliente, cuenta, factura, productos, montoAbonado,
      totalEfectivoContrato, totalAbonadoAntes, totalAbonadoDespues, balancePendiente,
      porcentajePagado, cuotasPagadas, movimientosHtml, productosHtml, moneda,
    })

    const nombre = `Recibo_Avance_${cuenta.no_factura || cuenta.id}_${noRecibo}.pdf`
    const res = await window.electron.invoke('generate:pdf', html, nombre) as { success: boolean; dataUrl?: string; error?: string }

    if (res.success && res.dataUrl) {
      const resp = await fetch(res.dataUrl)
      const blob = await resp.blob()
      const url = URL.createObjectURL(blob)
      const Swal = (await import('sweetalert2')).default
      const result = await Swal.fire({
        title: `Recibo de Avance #${noRecibo}`,
        html: `<iframe src="${url}" style="width:100%;height:75vh;border:0;border-radius:6px;background:#fff"></iframe>`,
        width: '90vw',
        padding: '1rem',
        showCancelButton: true,
        confirmButtonText: 'Descargar PDF',
        cancelButtonText: 'Cerrar',
        focusConfirm: false,
        customClass: { popup: 'swal-pdf-popup' },
      })
      if (result.isConfirmed) {
        const resp2 = await fetch(url)
        const blob2 = await resp2.blob()
        const buffer = await blob2.arrayBuffer()
        const bytes = new Uint8Array(buffer)
        let binary = ''
        for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
        const dataUrl = `data:application/pdf;base64,${btoa(binary)}`
        const saveRes = await window.electron.invoke('save:pdf', dataUrl, nombre) as { success: boolean; error?: string }
        if (saveRes.success) toast.add({ severity: 'success', summary: 'Guardado', detail: 'PDF descargado', life: 2000 })
        else toast.add({ severity: 'error', summary: 'Error', detail: saveRes.error || 'No se pudo guardar', life: 3000 })
      }
      URL.revokeObjectURL(url)
    } else {
      toast.add({ severity: 'error', summary: 'Error', detail: res.error || 'No se pudo generar el PDF', life: 3000 })
    }
  } catch (error: any) {
    toast.add({ severity: 'error', summary: 'Error', detail: error.message || 'Error al generar recibo', life: 3000 })
  }
}

function productosHTML(productos: any[], moneda: string): string {
  if (!productos.length) return ''
  return `
    <div class="section-title">Productos / Servicios</div>
    <table class="table-products">
      <thead>
        <tr>
          <th style="width:4%">#</th>
          <th>Descripcion</th>
          <th style="width:8%" class="text-center">Cant.</th>
          <th style="width:15%" class="text-right">Precio Unit.</th>
          <th style="width:15%" class="text-right">Total</th>
        </tr>
      </thead>
      <tbody>
        ${productos.map((p: any, i: number) => {
          const nombre = p.nombre || p.descripcion || p.producto || 'Producto'
          const cant = Number(p.cantidad ?? p.quantity ?? 1)
          const precio = Number(p.precio_venta ?? p.precio_unitario ?? p.precio ?? p.price ?? 0)
          const total = Number(p.total ?? (precio * cant))
          return `<tr>
            <td class="text-center">${i + 1}</td>
            <td>${nombre}</td>
            <td class="text-center">${cant}</td>
            <td class="text-right">${moneda} ${formatCurrency(precio)}</td>
            <td class="text-right fw-bold">${moneda} ${formatCurrency(total)}</td>
          </tr>`
        }).join('')}
      </tbody>
      <tfoot>
        <tr class="total-row">
          <td colspan="4" class="text-right">Total Factura:</td>
          <td class="text-right">${moneda} ${formatCurrency(productos.reduce((s: number, p: any) => s + Number(p.total ?? ((p.precio_venta ?? p.precio_unitario ?? p.precio ?? 0) * (p.cantidad ?? p.quantity ?? 1))), 0))}</td>
        </tr>
      </tfoot>
    </table>`
}

function movimientosHTML(cuenta: any, pagos: any[], montoActual: number, fechaImp: string, moneda: string, nopagoEspecifico?: number): string {
  const movimientos: any[] = []
  const fechaVenta = cuenta.fecha_venta ? formatFecha(cuenta.fecha_venta) : fechaImp

  movimientos.push({
    fecha: fechaVenta,
    tipo: 'Apertura de Contrato',
    documento: `FACT-${cuenta.no_factura || ''}`,
    debito: cuenta.total || 0,
    credito: 0,
    balance: cuenta.total || 0,
    resaltado: false,
  })

  let balance = cuenta.total || 0

  for (const pago of pagos) {
    const esActual = nopagoEspecifico != null
      ? pago.nopago === nopagoEspecifico
      : Math.abs((pago.cantidad || 0) - montoActual) < 0.01
    const montoPago = Number(pago.cantidad) || 0
    balance -= montoPago
    movimientos.push({
      fecha: pago.fecha || fechaImp,
      tipo: esActual ? 'Abono recibido (Este recibo)' : 'Abono recibido',
      documento: `REC-${String(pago.nopago || '').padStart(4, '0')}`,
      debito: 0,
      credito: montoPago,
      balance: Math.max(0, balance),
      resaltado: esActual === true,
    })
  }

  if (nopagoEspecifico == null && (pagos.length === 0 || Math.abs((pagos[pagos.length - 1]?.cantidad || 0) - montoActual) >= 0.01)) {
    balance = (cuenta.total || 0) - (cuenta.abonado || 0)
    movimientos.push({
      fecha: fechaImp,
      tipo: 'Abono recibido (Este recibo)',
      documento: `REC-${String(pagos.length + 1).padStart(4, '0')}`,
      debito: 0,
      credito: montoActual,
      balance: Math.max(0, balance - montoActual),
      resaltado: true,
    })
  }

  return movimientos.map((m) => `
    <tr class="${m.resaltado ? 'row-highlight' : ''}">
      <td class="text-center">${m.fecha}</td>
      <td>${m.tipo}</td>
      <td class="text-center">${m.documento}</td>
      <td class="text-right">${m.debito > 0 ? moneda + ' ' + formatCurrency(m.debito) : '-'}</td>
      <td class="text-right">${m.credito > 0 ? moneda + ' ' + formatCurrency(m.credito) : '-'}</td>
      <td class="text-right fw-bold">${moneda} ${formatCurrency(m.balance)}</td>
    </tr>
  `).join('')
}

function buildReciboHtml({
  empresa, logo, noRecibo, fechaImpresion, horaImpresion, usuario,
  cliente, cuenta, factura, productos, montoAbonado,
  totalEfectivoContrato, totalAbonadoAntes, totalAbonadoDespues, balancePendiente,
  porcentajePagado, cuotasPagadas, movimientosHtml, productosHtml, moneda,
}: any): string {
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<title>Recibo de Avance - ${noRecibo}</title>
<style>
  @page { size: letter; margin: 6mm 8mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 8.5pt; color: #1e293b; line-height: 1.45; }

  .page { max-width: 780px; margin: 0 auto; padding: 6px 0; }

  /* ── HEADER ── */
  .header { display: flex; align-items: stretch; gap: 14px; padding-bottom: 10px; border-bottom: 3px solid #1e3a5f; margin-bottom: 10px; }
  .header-logo { flex-shrink: 0; display: flex; align-items: center; }
  .header-logo img { max-width: 85px; max-height: 65px; object-fit: contain; }
  .header-info { flex: 1; display: flex; flex-direction: column; justify-content: center; }
  .header-info h1 { font-size: 15pt; color: #1e3a5f; margin: 0 0 1px 0; font-weight: 800; letter-spacing: -0.3px; }
  .header-info .slogan { font-size: 7pt; color: #64748b; margin: 0 0 3px 0; }
  .header-info .details { font-size: 7pt; color: #475569; line-height: 1.35; }
  .header-info .details span { display: inline-block; }
  .header-info .details .sep { color: #cbd5e1; margin: 0 5px; }
  .header-right { text-align: right; flex-shrink: 0; display: flex; flex-direction: column; justify-content: center; align-items: flex-end; min-width: 140px; }
  .header-right .badge { background: #1e3a5f; color: #fff; font-size: 7pt; font-weight: 700; text-transform: uppercase; letter-spacing: 1.5px; padding: 2px 10px; border-radius: 3px; display: inline-block; }
  .header-right .doc-number { font-size: 14pt; font-weight: 800; color: #1e3a5f; margin: 2px 0; letter-spacing: -0.5px; }
  .header-right .doc-date { font-size: 7pt; color: #64748b; }

  /* ── SECTION TITLES ── */
  .section-title { font-size: 7.5pt; font-weight: 700; color: #fff; background: #1e3a5f; text-transform: uppercase; letter-spacing: 1px; padding: 4px 10px; border-radius: 3px; margin: 10px 0 6px 0; }

  /* ── INFO GRID ── */
  .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 2px 18px; margin-bottom: 4px; }
  .info-row { display: flex; font-size: 8pt; padding: 1.5px 0; border-bottom: 1px dotted #e2e8f0; }
  .info-row .lbl { color: #64748b; min-width: 95px; font-weight: 500; }
  .info-row .val { color: #1e293b; font-weight: 600; }

  /* ── MONTO LETRAS ── */
  .monto-box { background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%); border: 1.5px solid #cbd5e1; border-radius: 5px; padding: 10px 14px; margin: 8px 0; text-align: center; }
  .monto-box .lbl { font-size: 7pt; color: #64748b; text-transform: uppercase; letter-spacing: 1px; }
  .monto-box .letras { font-size: 9pt; font-weight: 700; color: #1e3a5f; text-transform: uppercase; margin: 3px 0; }
  .monto-box .numeros { font-size: 19pt; font-weight: 800; color: #0f172a; letter-spacing: 0.5px; }

  /* ── CONCEPT BOXES ── */
  .concept-row { display: flex; gap: 10px; margin: 5px 0; }
  .concept-item { flex: 1; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; padding: 6px 10px; }
  .concept-item .lbl { font-size: 6.5pt; color: #64748b; text-transform: uppercase; letter-spacing: 0.8px; }
  .concept-item .val { font-size: 8.5pt; font-weight: 600; color: #1e293b; }
  .concept-item.accent { border-left: 3px solid #1e3a5f; }
  .concept-item.accent-green { border-left: 3px solid #16a34a; }

  /* ── TABLES ── */
  table { width: 100%; border-collapse: collapse; margin: 4px 0; }
  thead th { background: #f1f5f9; color: #475569; font-size: 7pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.4px; padding: 5px 7px; border-bottom: 1.5px solid #94a3b8; text-align: left; }
  tbody td { padding: 4px 7px; border-bottom: 1px solid #e2e8f0; font-size: 8pt; }
  tbody tr:nth-child(even) { background: #fafbfc; }
  tbody tr:hover { background: #f1f5f9; }
  .text-center { text-align: center; }
  .text-right { text-align: right; }
  .fw-bold { font-weight: 700; }
  .row-highlight { background: #eff6ff !important; }
  .row-highlight td { border-bottom: 1px solid #bfdbfe; font-weight: 600; color: #1e40af; }
  tfoot td { padding: 5px 7px; font-size: 8pt; }
  tfoot .total-row td { font-weight: 700; font-size: 9pt; color: #1e3a5f; border-top: 2px solid #1e3a5f; background: #f1f5f9; }

  /* ── RESUMEN CARDS ── */
  .resumen-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; margin: 6px 0; }
  .rcard { border-radius: 4px; padding: 7px 8px; text-align: center; border: 1px solid #e2e8f0; background: #fff; }
  .rcard .rcl { font-size: 6.5pt; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px; }
  .rcard .rcv { font-size: 11pt; font-weight: 700; margin-top: 1px; }
  .rcard.primary { background: #eff6ff; border-color: #bfdbfe; }
  .rcard.primary .rcv { color: #1e40af; }
  .rcard.success { background: #f0fdf4; border-color: #bbf7d0; }
  .rcard.success .rcv { color: #16a34a; }
  .rcard.danger { background: #fef2f2; border-color: #fecaca; }
  .rcard.danger .rcv { color: #dc2626; }
  .rcard.info { background: #f0f9ff; border-color: #bae6fd; }
  .rcard.info .rcv { color: #0284c7; }

  .resumen-foot { display: flex; gap: 16px; margin-top: 2px; font-size: 7.5pt; color: #475569; padding: 4px 0; }

  /* ── OBSERVACIONES ── */
  .obs-box { border: 1px solid #e2e8f0; border-radius: 4px; padding: 7px 10px; min-height: 32px; margin: 4px 0; font-size: 8pt; color: #475569; background: #fafbfc; }

  /* ── FIRMAS ── */
  .firmas { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 16px; margin-top: 14px; padding-top: 10px; border-top: 1.5px solid #e2e8f0; }
  .firma-item { text-align: center; }
  .firma-line { border-top: 1px solid #94a3b8; margin: 26px 8px 3px 8px; }
  .firma-label { font-size: 7pt; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px; }

  /* ── FOOTER ── */
  .footer { text-align: center; margin-top: 12px; padding-top: 6px; border-top: 1px solid #e2e8f0; font-size: 6.5pt; color: #94a3b8; line-height: 1.4; }

  /* ── PRODUCTOS TABLE ── */
  .table-products tbody tr td:first-child { color: #94a3b8; font-weight: 500; }
  .table-products tbody tr td:nth-child(2) { font-weight: 500; }
</style>
</head>
<body>
<div class="page">

  <!-- ═══════════════════ HEADER ═══════════════════ -->
  <div class="header">
    <div class="header-logo">
      ${logo ? `<img src="${logo}" alt="Logo">` : ''}
    </div>
    <div class="header-info">
      <h1>${empresa.nombre || 'MI EMPRESA'}</h1>
      ${empresa.slogan ? `<div class="slogan">${empresa.slogan}</div>` : ''}
      <div class="details">
        ${[
          empresa.direccion,
          empresa.telefono ? `Tel: ${empresa.telefono}` : '',
          empresa.email || '',
        ].filter(Boolean).join('<span class="sep">|</span>')}
        <br>
        ${empresa.legal || empresa.rnc ? `<span class="sep">RNC:</span> ${empresa.legal || empresa.rnc}` : ''}
      </div>
    </div>
    <div class="header-right">
      <div class="badge">Recibo de Avance</div>
      <div class="doc-number">#${noRecibo}</div>
      <div class="doc-date">${fechaImpresion} &mdash; ${horaImpresion}</div>
    </div>
  </div>

  <!-- ═══════════════════ CLIENTE ═══════════════════ -->
  <div class="section-title">Datos del Cliente</div>
  <div class="info-grid">
    <div class="info-row"><span class="lbl">Cliente:</span><span class="val">${cuenta.nombre_cliente || ''}</span></div>
    <div class="info-row"><span class="lbl">Codigo:</span><span class="val">${cliente.codigo || cliente.id || cuenta.cod_cliente || '-'}</span></div>
    <div class="info-row"><span class="lbl">Cedula / RNC:</span><span class="val">${cliente.cedula || cliente.rnc || '-'}</span></div>
    <div class="info-row"><span class="lbl">Telefono:</span><span class="val">${cuenta.telefono_cliente || cliente.telefono || '-'}</span></div>
    <div class="info-row"><span class="lbl">Direccion:</span><span class="val">${cliente.direccion || '-'}</span></div>
    <div class="info-row"><span class="lbl">Email:</span><span class="val">${cliente.email || '-'}</span></div>
    <div class="info-row"><span class="lbl">Factura / Contrato:</span><span class="val">${cuenta.no_factura || '-'}</span></div>
    <div class="info-row"><span class="lbl">Fecha de Emision:</span><span class="val">${formatFecha(cuenta.fecha_venta) || '-'}</span></div>
  </div>

  <!-- ═══════════════════ PRODUCTOS ═══════════════════ -->
  ${productosHtml}

  <!-- ═══════════════════ MONTO EN LETRAS ═══════════════════ -->
  <div class="monto-box">
    <div class="lbl">Hemos recibido la suma de</div>
    <div class="letras">${numeroALetras(montoAbonado)}</div>
    <div class="numeros">${moneda} ${formatCurrency(montoAbonado)}</div>
  </div>

  <!-- ═══════════════════ RECIBIDO DE / CONCEPTO ═══════════════════ -->
  <div class="concept-row">
    <div class="concept-item accent">
      <div class="lbl">Recibido de</div>
      <div class="val">${cuenta.nombre_cliente || ''}</div>
    </div>
    <div class="concept-item accent-green">
      <div class="lbl">Concepto</div>
      <div class="val">Abono a Cuenta por Cobrar &mdash; Contrato #${cuenta.no_factura || ''}</div>
    </div>
  </div>

  <!-- ═══════════════════ FORMA DE PAGO ═══════════════════ -->
  <div class="section-title">Forma de Pago</div>
  <table>
    <thead>
      <tr><th>Medio</th><th>Referencia</th><th>Banco / Entidad</th><th class="text-right">Monto</th></tr>
    </thead>
    <tbody>
      ${(() => {
        const metodo = (factura?.metodo_pago || 'EFECTIVO').toUpperCase()
        const efectivo = factura?.efectivo || (metodo === 'EFECTIVO' ? montoAbonado : 0)
        const tarjeta = factura?.tarjeta || (metodo === 'TARJETA' ? montoAbonado : 0)
        const transferencia = factura?.transferencia || (metodo === 'TRANSFERENCIA' ? montoAbonado : 0)
        const cheque = factura?.cheque || (metodo === 'CHEQUE' ? montoAbonado : 0)
        let rows = ''
        if (efectivo > 0) rows += `<tr><td>Efectivo</td><td>—</td><td>—</td><td class="text-right fw-bold">${moneda} ${formatCurrency(efectivo)}</td></tr>`
        if (tarjeta > 0) rows += `<tr><td>Tarjeta</td><td>${factura?.financiera || '—'}</td><td>—</td><td class="text-right fw-bold">${moneda} ${formatCurrency(tarjeta)}</td></tr>`
        if (transferencia > 0) rows += `<tr><td>Transferencia</td><td>—</td><td>—</td><td class="text-right fw-bold">${moneda} ${formatCurrency(transferencia)}</td></tr>`
        if (cheque > 0) rows += `<tr><td>Cheque</td><td>${factura?.cheque || '—'}</td><td>—</td><td class="text-right fw-bold">${moneda} ${formatCurrency(cheque)}</td></tr>`
        if (!rows) rows += `<tr><td>Efectivo</td><td>—</td><td>—</td><td class="text-right fw-bold">${moneda} ${formatCurrency(montoAbonado)}</td></tr>`
        return rows
      })()}
    </tbody>
    <tfoot>
      <tr class="total-row">
        <td colspan="3" class="text-right">Total Pagado:</td>
        <td class="text-right">${moneda} ${formatCurrency(montoAbonado)}</td>
      </tr>
    </tfoot>
  </table>

  <!-- ═══════════════════ MOVIMIENTOS ═══════════════════ -->
  <div class="section-title">Movimientos de la Cuenta</div>
  <table>
    <thead>
      <tr>
        <th class="text-center" style="width:12%">Fecha</th>
        <th style="width:28%">Tipo de Movimiento</th>
        <th class="text-center" style="width:14%">Documento</th>
        <th class="text-right" style="width:15%">Debito</th>
        <th class="text-right" style="width:15%">Credito</th>
        <th class="text-right" style="width:16%">Balance</th>
      </tr>
    </thead>
    <tbody>
      ${movimientosHtml}
    </tbody>
  </table>

  <!-- ═══════════════════ RESUMEN ═══════════════════ -->
  <div class="section-title">Resumen del Contrato</div>
  <div class="resumen-grid">
    <div class="rcard primary"><div class="rcl">Monto del Contrato</div><div class="rcv">${moneda} ${formatCurrency(totalEfectivoContrato)}</div></div>
    ${cuenta.interes > 0 ? `<div class="rcard" style="background:#faf5ff;border-color:#e9d5ff;"><div class="rcl" style="color:#7e22ce;">Interés (${cuenta.porcentaje_interes || 0}%)</div><div class="rcv" style="color:#7e22ce;">${moneda} ${formatCurrency(cuenta.interes)}</div></div>` : ''}
    <div class="rcard" style="${cuenta.interes > 0 ? 'background:#f8fafc;border-color:#e2e8f0;' : ''}"><div class="rcl">Total Original</div><div class="rcv">${moneda} ${formatCurrency(cuenta.total)}</div></div>
    <div class="rcard"><div class="rcl">Abonado Antes</div><div class="rcv">${moneda} ${formatCurrency(totalAbonadoAntes)}</div></div>
    <div class="rcard success"><div class="rcl">Este Recibo</div><div class="rcv">${moneda} ${formatCurrency(montoAbonado)}</div></div>
    <div class="rcard success"><div class="rcl">Total Abonado</div><div class="rcv">${moneda} ${formatCurrency(totalAbonadoDespues)}</div></div>
    <div class="rcard danger"><div class="rcl">Balance Pendiente</div><div class="rcv">${moneda} ${formatCurrency(balancePendiente)}</div></div>
    <div class="rcard info"><div class="rcl">% Pagado</div><div class="rcv">${porcentajePagado.toFixed(1)}%</div></div>
  </div>
  <div class="resumen-foot">
    <span><strong>Cuotas Pagadas:</strong> ${cuotasPagadas}</span>
    <span><strong>Proxima Cuota:</strong> ${balancePendiente > 0 ? (formatFecha(cuenta.fecha_vencimiento) || 'Pendiente') : 'Pagada en su totalidad'}</span>
    <span><strong>Estado:</strong> ${cuenta.estado || 'ACTIVA'}</span>
  </div>

  <!-- ═══════════════════ OBSERVACIONES ═══════════════════ -->
  <div class="section-title">Observaciones</div>
  <div class="obs-box">${cuenta.notas || 'Ninguna'}</div>

  <!-- ═══════════════════ FIRMAS ═══════════════════ -->
  <div class="firmas">
    <div class="firma-item"><div class="firma-line"></div><div class="firma-label">Firma del Cliente</div></div>
    <div class="firma-item"><div class="firma-line"></div><div class="firma-label">Firma del Cajero</div></div>
    <div class="firma-item"><div class="firma-line"></div><div class="firma-label">Firma Autorizada</div></div>
  </div>

  <!-- ═══════════════════ FOOTER ═══════════════════ -->
  <div class="footer">
    Generado el ${fechaImpresion} a las ${horaImpresion} por ${usuario || 'Sistema'} &bull;
    ${empresa.nombre || 'TM POS'} &bull;
    RNC: ${empresa.legal || empresa.rnc || 'N/A'}
    <br>
    Este es un documento generado electronicamente y no requiere firma humeda.
    Valido como comprobante de pago.
  </div>

</div>
</body>
</html>`
}

defineExpose({ generarRecibo })
</script>

<template>
  <div style="display:none"><Toast /></div>
</template>
