<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Button from 'primevue/button'
import InputText from 'primevue/inputtext'
import InputNumber from 'primevue/inputnumber'
import InputOtp from 'primevue/inputotp'
import InputTextarea from 'primevue/textarea'
import Select from 'primevue/select'
import Dialog from 'primevue/dialog'
import Tag from 'primevue/tag'
import Fieldset from 'primevue/fieldset'
import ConfirmDialog from 'primevue/confirmdialog'
import { useConfirm } from 'primevue/useconfirm'
import { useToast } from 'primevue/usetoast'
import Toast from 'primevue/toast'
import TicketCuentaCobrarPrint from './TicketCuentaCobrarPrint.vue'
import ReciboAvanceCuentaCobrar from './ReciboAvanceCuentaCobrar.vue'
import Swal from 'sweetalert2'

const route = useRoute()
const router = useRouter()
const toast = useToast()
const confirm = useConfirm()
const ticketRef = ref<InstanceType<typeof TicketCuentaCobrarPrint> | null>(null)
const reciboRef = ref<InstanceType<typeof ReciboAvanceCuentaCobrar> | null>(null)

const cuenta = ref<any>(null)
const loading = ref(true)
const guardando = ref(false)
const productosFactura = ref<any[]>([])
const facturaRelacionada = ref<any>(null)
const montoPago = ref(0)
const pagoCapital = ref(0)
const pagoInteres = ref(0)
const pagoDetalle = ref('')
const pagoNota = ref('')
const editando = ref(false)
const datosEdit = ref({ nombre_cliente: '', telefono_cliente: '', notas: '' })

const totalConInteres = computed(() => (cuenta.value?.total || 0) + (cuenta.value?.interes || 0))

// Delete OTP
const deleteDialogVisible = ref(false)
const deleteOtpEnviado = ref(false)
const deleteOtpLoading = ref(false)
const deleteOtpConfirmando = ref(false)
const deleteOtp = ref('')
const deleteOtpEmail = ref('')
const deleteOtpError = ref('')

// Delete all payments OTP
const deleteAbonosDialogVisible = ref(false)
const deleteAbonosOtpEnviado = ref(false)
const deleteAbonosOtpLoading = ref(false)
const deleteAbonosOtpConfirmando = ref(false)
const deleteAbonosOtp = ref('')
const deleteAbonosOtpEmail = ref('')
const deleteAbonosOtpError = ref('')

const guardandoInteres = ref(false)
const interesTimeout = ref<ReturnType<typeof setTimeout> | null>(null)

const interesCalculado = computed(() => ((cuenta.value?.total || 0) * (cuenta.value?.porcentaje_interes || 0)) / 100)

// Phone dialog
const dialogTelefono = ref(false)
const telefonoInput = ref('')
const telefonoAccion = ref<'whatsapp' | 'notificar'>('whatsapp')

const estadosDisponibles = [
  { label: 'Activa', value: 'ACTIVA' },
  { label: 'Pagada', value: 'PAGADA' },
  { label: 'Vencida', value: 'VENCIDA' },
]

const pagosHistorial = computed(() => {
  if (!cuenta.value) return []
  try {
    const p = JSON.parse(cuenta.value.pagos || '[]')
    return Array.isArray(p) ? p : []
  } catch { return [] }
})

function formatCurrency(n: number): string {
  return Number(n || 0).toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function formatFecha(fechaStr: string): string {
  if (!fechaStr) return ''
  const d = new Date(fechaStr)
  if (isNaN(d.getTime())) return fechaStr
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

function getEstadoSeverity(estado: string): 'success' | 'danger' | 'warn' | 'info' | undefined {
  switch (estado) {
    case 'ACTIVA': return 'warn'
    case 'PAGADA': return 'success'
    case 'VENCIDA': return 'danger'
    default: return 'info'
  }
}

function volver() {
  router.push('/contabilidad')
}

async function cargarCuenta() {
  loading.value = true
  try {
    const id = Number(route.params.id)
    const res = await window.db.getAll('cuentas_cobrar')
    if (res.success && res.data) {
      const found = res.data.find((c: any) => c.id === id)
      if (found) {
        cuenta.value = found
        montoPago.value = found.saldo
        datosEdit.value = {
          nombre_cliente: found.nombre_cliente || '',
          telefono_cliente: found.telefono_cliente || '',
          notas: found.notas || '',
          interes: found.interes || 0,
          porcentaje_interes: found.porcentaje_interes || 0,
        }
      } else {
        toast.add({ severity: 'error', summary: 'Error', detail: 'Cuenta no encontrada', life: 3000 })
        volver()
        return
      }
    }
    // Cargar factura relacionada y productos
    const resFact = await window.db.getAll('facturas')
    if (resFact.success && resFact.data && cuenta.value) {
      const factura = resFact.data.find((f: any) => f.no_factura === cuenta.value.no_factura)
      if (factura) {
        facturaRelacionada.value = factura
        try {
          const prods = typeof factura.productos === 'string' ? JSON.parse(factura.productos) : factura.productos
          productosFactura.value = Array.isArray(prods) ? prods : []
        } catch { productosFactura.value = [] }
      }
    }
  } catch (e: any) {
    toast.add({ severity: 'error', summary: 'Error', detail: e.message || 'Error al cargar', life: 3000 })
  } finally {
    loading.value = false
  }
}

// Interest
async function actualizarInteres() {
  if (!cuenta.value) return
  const pct = Number(cuenta.value.porcentaje_interes) || 0
  const interes = (cuenta.value.total || 0) * pct / 100
  const saldo = Math.max(0, (cuenta.value.total || 0) + interes - (cuenta.value.abonado || 0))
  guardandoInteres.value = true
  try {
    await window.db.update('cuentas_cobrar', cuenta.value.id, { porcentaje_interes: pct, interes, saldo })
    cuenta.value.porcentaje_interes = pct
    cuenta.value.interes = interes
    cuenta.value.saldo = saldo
  } catch {}
  guardandoInteres.value = false
}

function onInteresChange() {
  if (interesTimeout.value) clearTimeout(interesTimeout.value)
  interesTimeout.value = setTimeout(() => actualizarInteres(), 500)
}

// Edit account
function iniciarEdicion() {
  if (!cuenta.value) return
  datosEdit.value = {
    nombre_cliente: cuenta.value.nombre_cliente || '',
    telefono_cliente: cuenta.value.telefono_cliente || '',
    notas: cuenta.value.notas || '',
  }
  editando.value = true
}

async function guardarEdicion() {
  if (!cuenta.value) return
  guardando.value = true
  try {
    await window.db.update('cuentas_cobrar', cuenta.value.id, {
      nombre_cliente: datosEdit.value.nombre_cliente,
      telefono_cliente: datosEdit.value.telefono_cliente,
      notas: datosEdit.value.notas,
    })
    cuenta.value.nombre_cliente = datosEdit.value.nombre_cliente
    cuenta.value.telefono_cliente = datosEdit.value.telefono_cliente
    cuenta.value.notas = datosEdit.value.notas
    editando.value = false
    toast.add({ severity: 'success', summary: 'Guardado', detail: 'Datos actualizados', life: 2000 })
  } catch (e: any) {
    toast.add({ severity: 'error', summary: 'Error', detail: e.message, life: 3000 })
  } finally {
    guardando.value = false
  }
}

function cancelarEdicion() {
  editando.value = false
}

// Auto-calculate capital/interes breakdown when monto changes
watch(montoPago, (val) => {
  if (!cuenta.value) return
  const capitalRestante = Math.max(0, (cuenta.value.total || 0) - (cuenta.value.abonado || 0))
  const nuevoCapital = Math.min(val, capitalRestante)
  pagoCapital.value = nuevoCapital
  pagoInteres.value = Math.max(0, val - nuevoCapital)
})

function resetPagoForm() {
  pagoDetalle.value = ''
  pagoNota.value = ''
}

// Payments
async function registrarPago() {
  if (!cuenta.value || montoPago.value <= 0) return
  if (montoPago.value > cuenta.value.saldo) {
    toast.add({ severity: 'warn', summary: 'Monto excede el saldo', detail: `Saldo: $${formatCurrency(cuenta.value.saldo)}`, life: 3000 })
    return
  }
  const montoAbono = montoPago.value
  guardando.value = true
  try {
    let pagos: any[] = []
    try {
      pagos = JSON.parse(cuenta.value.pagos || '[]')
      if (!Array.isArray(pagos)) pagos = []
    } catch { pagos = [] }

    const ahora = new Date()
    const capitalPropuesto = Math.min(montoAbono, Math.max(0, (cuenta.value.total || 0) - (cuenta.value.abonado || 0)))
    const interesPropuesto = montoAbono - capitalPropuesto
    pagos.push({
      nopago: pagos.length + 1,
      cantidad: montoAbono,
      capital: pagoCapital.value,
      interes_pago: pagoInteres.value,
      detalle: pagoDetalle.value,
      nota: pagoNota.value,
      fecha: ahora.toLocaleDateString('es-DO'),
      hora: `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`,
    })

    const nuevoAbonado = pagos.reduce((sum: number, p: any) => sum + (Number(p.cantidad) || 0), 0)
    const totalEfectivo = (cuenta.value.total || 0) + (cuenta.value.interes || 0)
    const nuevoSaldo = totalEfectivo - nuevoAbonado
    const nuevoEstado = nuevoSaldo <= 0 ? 'PAGADA' : 'ACTIVA'

    await window.db.update('cuentas_cobrar', cuenta.value.id, {
      abonado: nuevoAbonado,
      saldo: nuevoSaldo,
      estado: nuevoEstado,
      pagos: JSON.stringify(pagos),
    })

    cuenta.value.pagos = JSON.stringify(pagos)
    cuenta.value.abonado = nuevoAbonado
    cuenta.value.saldo = nuevoSaldo
    cuenta.value.estado = nuevoEstado
    montoPago.value = nuevoSaldo > 0 ? nuevoSaldo : 0

    await ticketRef.value?.printTicket(cuenta.value, montoAbono, nuevoAbonado, nuevoSaldo)

    toast.add({ severity: 'success', summary: 'Pago registrado', detail: `$${formatCurrency(montoAbono)} abonados`, life: 3000 })
    resetPagoForm()

    await reciboRef.value?.generarRecibo(cuenta.value, montoAbono)
  } catch (e: any) {
    toast.add({ severity: 'error', summary: 'Error', detail: e.message, life: 3000 })
  } finally {
    guardando.value = false
  }
}

async function pagoCompleto() {
  if (!cuenta.value || cuenta.value.saldo <= 0) return
  montoPago.value = cuenta.value.saldo
  await registrarPago()
}

async function eliminarPago(index: number) {
  if (!cuenta.value) return
  let pagos: any[] = []
  try {
    pagos = JSON.parse(cuenta.value.pagos || '[]')
    if (!Array.isArray(pagos)) pagos = []
  } catch { pagos = [] }

  pagos.splice(index, 1)
  pagos.forEach((p: any, i: number) => { p.nopago = i + 1 })

  const nuevoAbonado = pagos.reduce((sum: number, p: any) => sum + (Number(p.cantidad) || 0), 0)
  const totalEfectivo = (cuenta.value.total || 0) + (cuenta.value.interes || 0)
  const nuevoSaldo = totalEfectivo - nuevoAbonado
  const nuevoEstado = nuevoSaldo <= 0 ? 'PAGADA' : 'ACTIVA'

  try {
    await window.db.update('cuentas_cobrar', cuenta.value.id, {
      abonado: nuevoAbonado,
      saldo: nuevoSaldo,
      estado: nuevoEstado,
      pagos: JSON.stringify(pagos),
    })
    cuenta.value.pagos = JSON.stringify(pagos)
    cuenta.value.abonado = nuevoAbonado
    cuenta.value.saldo = nuevoSaldo
    cuenta.value.estado = nuevoEstado
    montoPago.value = nuevoSaldo
    toast.add({ severity: 'info', summary: 'Pago eliminado', detail: `$${formatCurrency(pagos[index]?.cantidad || 0)} removido`, life: 3000 })
  } catch (e: any) {
    toast.add({ severity: 'error', summary: 'Error', detail: e.message, life: 3000 })
  }
}

// Change status
async function cambiarEstado(estado: string) {
  if (!cuenta.value) return
  guardando.value = true
  try {
    await window.db.update('cuentas_cobrar', cuenta.value.id, { estado })
    cuenta.value.estado = estado
    toast.add({ severity: 'success', summary: 'Estado actualizado', detail: estado, life: 2000 })
  } catch (e: any) {
    toast.add({ severity: 'error', summary: 'Error', detail: e.message, life: 3000 })
  } finally {
    guardando.value = false
  }
}

// Delete all payments with OTP
function confirmarBorrarAbonos() {
  if (!cuenta.value || !pagosHistorial.value.length) return
  deleteAbonosOtpEnviado.value = false
  deleteAbonosOtp.value = ''
  deleteAbonosOtpEmail.value = ''
  deleteAbonosOtpError.value = ''
  deleteAbonosDialogVisible.value = true
}

async function solicitarOtpBorrarAbonos() {
  if (!cuenta.value) return
  deleteAbonosOtpError.value = ''
  deleteAbonosOtp.value = ''
  deleteAbonosOtpLoading.value = true
  try {
    const res = await window.electron.invoke('facturas:solicitarOtpEliminar', {
      id: cuenta.value.id,
      facturaIds: [cuenta.value.id],
      no_factura: cuenta.value.no_factura || '',
      nombre_cliente: cuenta.value.nombre_cliente || '',
      cantidad: pagosHistorial.value.length,
      total: cuenta.value.abonado || 0,
    }) as any
    if (res.success) {
      deleteAbonosOtpEmail.value = res.data?.email || ''
      deleteAbonosOtpEnviado.value = true
      toast.add({ severity: 'success', summary: 'Codigo enviado', detail: 'Revisa el correo de la empresa', life: 3000 })
    } else {
      deleteAbonosOtpError.value = res.error || 'No se pudo enviar el codigo'
    }
  } catch (e: any) {
    deleteAbonosOtpError.value = e.message || 'Error solicitando codigo'
  } finally {
    deleteAbonosOtpLoading.value = false
  }
}

async function borrarAbonos() {
  if (!cuenta.value) return
  try {
    deleteAbonosOtpError.value = ''
    const codigo = String(deleteAbonosOtp.value || '').replace(/\D/g, '')
    if (!/^\d{4}$/.test(codigo)) {
      deleteAbonosOtpError.value = 'Introduce el codigo de 4 digitos'
      return
    }
    deleteAbonosOtpConfirmando.value = true
    const otpRes = await window.electron.invoke('facturas:confirmarOtpEliminar', {
      facturaId: cuenta.value.id,
      facturaIds: [cuenta.value.id],
      codigo,
    }) as any
    if (!otpRes.success) {
      deleteAbonosOtpError.value = otpRes.error || 'Codigo no valido'
      return
    }
    const totalEfectivo = (cuenta.value.total || 0) + (cuenta.value.interes || 0)
    await window.db.update('cuentas_cobrar', cuenta.value.id, {
      abonado: 0,
      saldo: totalEfectivo,
      estado: 'ACTIVA',
      pagos: '[]',
    })
    cuenta.value.abonado = 0
    cuenta.value.saldo = totalEfectivo
    cuenta.value.estado = 'ACTIVA'
    cuenta.value.pagos = '[]'
    montoPago.value = totalEfectivo
    deleteAbonosDialogVisible.value = false
    toast.add({ severity: 'info', summary: 'Abonos eliminados', detail: 'Todos los abonos fueron borrados', life: 3000 })
  } catch (e: any) {
    toast.add({ severity: 'error', summary: 'Error', detail: e.message || 'Error al eliminar abonos', life: 3000 })
  } finally {
    deleteAbonosOtpConfirmando.value = false
  }
}

// Cancel account (with reason)
async function cancelarCuenta() {
  if (!cuenta.value) return
  const result = await Swal.fire({
    title: 'Cancelar Cuenta',
    text: 'Esta accion cancelara la cuenta por completo. ¿Deseas continuar?',
    icon: 'warning',
    input: 'textarea',
    inputLabel: 'Motivo de cancelacion (opcional)',
    inputPlaceholder: 'Escribe el motivo...',
    showCancelButton: true,
    confirmButtonText: 'Si, cancelar',
    cancelButtonText: 'No, volver',
    confirmButtonColor: '#d33',
  })
  if (!result.isConfirmed) return
  guardando.value = true
  try {
    const pagos: any[] = []
    try {
      const p = JSON.parse(cuenta.value.pagos || '[]')
      if (Array.isArray(p)) pagos.push(...p)
    } catch {}

    const notasCancelacion = result.value
      ? `CANCELADO: ${result.value}`
      : 'CANCELADO SIN MOTIVO'

    await window.db.update('cuentas_cobrar', cuenta.value.id, {
      estado: 'CANCELADA',
      saldo: 0,
      notas: cuenta.value.notas
        ? `${cuenta.value.notas}\n${notasCancelacion}`
        : notasCancelacion,
    })
    cuenta.value.estado = 'CANCELADA'
    cuenta.value.saldo = 0
    toast.add({ severity: 'info', summary: 'Cuenta cancelada', detail: 'La cuenta ha sido cancelada', life: 3000 })
  } catch (e: any) {
    toast.add({ severity: 'error', summary: 'Error', detail: e.message, life: 3000 })
  } finally {
    guardando.value = false
  }
}

// Delete with OTP
function confirmarBorrar() {
  deleteOtpEnviado.value = false
  deleteOtp.value = ''
  deleteOtpEmail.value = ''
  deleteOtpError.value = ''
  deleteDialogVisible.value = true
}

async function solicitarOtpEliminar() {
  if (!cuenta.value) return
  deleteOtpError.value = ''
  deleteOtp.value = ''
  deleteOtpLoading.value = true
  try {
    const res = await window.electron.invoke('facturas:solicitarOtpEliminar', {
      id: cuenta.value.id,
      facturaIds: [cuenta.value.id],
      no_factura: cuenta.value.no_factura || '',
      nombre_cliente: cuenta.value.nombre_cliente || '',
      cantidad: 1,
      total: cuenta.value.total || 0,
    }) as any
    if (res.success) {
      deleteOtpEmail.value = res.data?.email || ''
      deleteOtpEnviado.value = true
      toast.add({ severity: 'success', summary: 'Codigo enviado', detail: 'Revisa el correo de la empresa', life: 3000 })
    } else {
      deleteOtpError.value = res.error || 'No se pudo enviar el codigo'
    }
  } catch (e: any) {
    deleteOtpError.value = e.message || 'Error solicitando codigo'
  } finally {
    deleteOtpLoading.value = false
  }
}

async function borrar() {
  if (!cuenta.value) return
  try {
    deleteOtpError.value = ''
    const codigo = String(deleteOtp.value || '').replace(/\D/g, '')
    if (!/^\d{4}$/.test(codigo)) {
      deleteOtpError.value = 'Introduce el codigo de 4 digitos'
      return
    }
    deleteOtpConfirmando.value = true
    const otpRes = await window.electron.invoke('facturas:confirmarOtpEliminar', {
      facturaId: cuenta.value.id,
      facturaIds: [cuenta.value.id],
      codigo,
    }) as any
    if (!otpRes.success) {
      deleteOtpError.value = otpRes.error || 'Codigo no valido'
      return
    }
    const res = await window.db.delete('cuentas_cobrar', cuenta.value.id)
    if (res.success) {
      toast.add({ severity: 'success', summary: 'Eliminada', detail: 'Cuenta eliminada correctamente', life: 3000 })
      deleteDialogVisible.value = false
      volver()
    } else {
      toast.add({ severity: 'error', summary: 'Error', detail: res.error || 'No se pudo eliminar', life: 3000 })
    }
  } catch (e: any) {
    toast.add({ severity: 'error', summary: 'Error', detail: e.message || 'Error al eliminar', life: 3000 })
  } finally {
    deleteOtpConfirmando.value = false
  }
}

// PDF
async function generarPdf() {
  if (!cuenta.value) return
  try {
    let empresa: any = {}
    try {
      const res = await window.db.getAll('empresa')
      if (res.success && res.data?.length) empresa = res.data[0]
    } catch {}

    const pagos: any[] = []
    try {
      const p = JSON.parse(cuenta.value.pagos || '[]')
      if (Array.isArray(p)) pagos.push(...p)
    } catch {}

    let productos: any[] = []
    try {
      const resFact = await window.db.getAll('facturas')
      if (resFact.success && resFact.data?.length) {
        const factura = resFact.data.find((f: any) => f.no_factura === cuenta.value.no_factura)
        if (factura?.productos) {
          const prods = typeof factura.productos === 'string' ? JSON.parse(factura.productos) : factura.productos
          if (Array.isArray(prods)) productos = prods
        }
      }
    } catch {}

    const html = buildEstadoCuentaHtml(cuenta.value, empresa, pagos, productos)
    const nombre = `Estado_Cuenta_${cuenta.value.no_factura || cuenta.value.id}.pdf`
    const res = await window.electron.invoke('generate:pdf', html, nombre) as { success: boolean; dataUrl?: string; error?: string }
    if (res.success && res.dataUrl) {
      const resp = await fetch(res.dataUrl)
      const blob = await resp.blob()
      const url = URL.createObjectURL(blob)
      const result = await Swal.fire({
        title: `Estado de Cuenta #${cuenta.value.no_factura || ''}`,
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
  } catch (e: any) {
    toast.add({ severity: 'error', summary: 'Error', detail: e.message || 'Error al generar PDF', life: 3000 })
  }
}

function buildEstadoCuentaHtml(cuenta: any, empresa: any, pagos: any[], productos: any[] = []): string {
  const logo = String(empresa?.logoprinter || empresa?.logo || '').trim()
  const ahora = new Date()
  const fecha = `${String(ahora.getDate()).padStart(2, '0')}/${String(ahora.getMonth() + 1).padStart(2, '0')}/${ahora.getFullYear()} ${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`
  const pagosHtml = pagos.map((p: any, i: number) => `
    <tr class="${i % 2 === 0 ? 'even' : 'odd'}">
      <td class="text-center">${i + 1}</td>
      <td class="text-center">${p.fecha || ''} ${p.hora || ''}</td>
      <td class="text-right">RD$ ${formatCurrency(p.cantidad)}</td>
    </tr>
  `).join('')
  const prodHtml = productos.map((p: any) => {
    const nom = p.nombre || p.descripcion || p.producto || '—'
    const cant = Number(p.cantidad ?? p.quantity ?? 1)
    const prec = Number(p.precio_venta ?? p.precio_unitario ?? p.precio ?? 0)
    const tot = Number(p.total ?? (cant * prec))
    return `<tr>
      <td>${nom}</td>
      <td class="text-center">${cant}</td>
      <td class="text-right">RD$ ${formatCurrency(prec)}</td>
      <td class="text-right">RD$ ${formatCurrency(tot)}</td>
    </tr>`
  }).join('')
  const totalProd = productos.reduce((s: number, p: any) => {
    const cant = Number(p.cantidad ?? p.quantity ?? 1)
    const prec = Number(p.precio_venta ?? p.precio_unitario ?? p.precio ?? 0)
    return s + Number(p.total ?? (cant * prec))
  }, 0)
  const interes = Number(cuenta.interes || 0)
  const pctInteres = Number(cuenta.porcentaje_interes || 0)
  const totalEfectivo = (cuenta.total || 0) + interes
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Estado de Cuenta ${cuenta.no_factura || ''}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    @page { size: letter; margin: 8mm; }
    body { background: #fff; color: #1e293b; font-family: 'Segoe UI', 'Helvetica Neue', Arial, sans-serif; font-size: 11px; line-height: 1.5; }
    .page { width: 100%; max-width: 700px; margin: 0 auto; padding: 25px 30px; }
    .header { text-align: center; padding-bottom: 14px; border-bottom: 3px double #175C8A; margin-bottom: 18px; }
    .header img { max-width: 130px; max-height: 75px; object-fit: contain; margin-bottom: 8px; }
    .header .emp-name { font-size: 20px; font-weight: 700; color: #175C8A; letter-spacing: 0.5px; }
    .header .emp-details { font-size: 10.5px; color: #64748b; margin-top: 4px; line-height: 1.6; }
    .title { text-align: center; font-size: 15px; font-weight: 800; margin: 0 0 18px; padding: 10px 0; background: linear-gradient(135deg, #175C8A, #1e3a5f); color: #fff; border-radius: 6px; letter-spacing: 2px; text-transform: uppercase; }
    .client-card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 14px; margin-bottom: 16px; background: #fafbfc; box-shadow: 0 1px 3px rgba(0,0,0,0.04); }
    .client-row { display: flex; flex-wrap: wrap; gap: 4px 20px; }
    .client-row .field { flex: 1 1 45%; }
    .client-row .field .lbl { font-size: 9px; text-transform: uppercase; color: #94a3b8; letter-spacing: 0.5px; }
    .client-row .field .val { font-size: 12px; font-weight: 600; color: #0f172a; }
    .client-row .field .val .badge { display: inline-block; font-size: 10px; font-weight: 600; padding: 1px 10px; border-radius: 10px; background: #dcfce7; color: #15803d; }
    .client-row .field .val .badge.activa { background: #dcfce7; color: #15803d; }
    .client-row .field .val .badge.pagada { background: #dbeafe; color: #1d4ed8; }
    .client-row .field .val .badge.vencida { background: #fee2e2; color: #b91c1c; }
    .totals { display: flex; justify-content: space-between; gap: 10px; margin-bottom: 18px; }
    .total-card { flex: 1; border-radius: 8px; padding: 12px 8px; text-align: center; border: 1px solid transparent; }
    .total-card .icon { font-size: 18px; margin-bottom: 2px; }
    .total-card .label { font-size: 9px; text-transform: uppercase; color: #64748b; letter-spacing: 0.5px; }
    .total-card .value { font-size: 17px; font-weight: 800; margin-top: 3px; }
    .total-card.total { background: #eff6ff; border-color: #bfdbfe; }
    .total-card.total .value { color: #2563eb; }
    .total-card.abonado { background: #f0fdf4; border-color: #bbf7d0; }
    .total-card.abonado .value { color: #16a34a; }
    .total-card.saldo { background: #fef2f2; border-color: #fecaca; }
    .total-card.saldo .value { color: #dc2626; }
    .section-title { font-size: 12px; font-weight: 700; color: #175C8A; margin-bottom: 8px; padding-bottom: 4px; border-bottom: 2px solid #e2e8f0; }
    table { width: 100%; border-collapse: collapse; border-radius: 6px; overflow: hidden; }
    thead th { background: #1e293b; color: #fff; padding: 7px 10px; font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; }
    thead th:first-child { border-radius: 6px 0 0 0; }
    thead th:last-child { border-radius: 0 6px 0 0; }
    tbody td { padding: 6px 10px; font-size: 11px; }
    tbody tr.odd td { background: #ffffff; }
    tbody tr.even td { background: #f8fafc; }
    tbody tr:last-child td:first-child { border-radius: 0 0 0 6px; }
    tbody tr:last-child td:last-child { border-radius: 0 0 6px 0; }
    tbody tr.total-row td { background: #f1f5f9; font-weight: 700; font-size: 12px; border-top: 2px solid #cbd5e1; }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .no-data { text-align: center; padding: 20px; color: #94a3b8; font-size: 13px; background: #f8fafc; border-radius: 6px; border: 1px dashed #e2e8f0; }
    .footer { text-align: center; margin-top: 22px; padding-top: 12px; border-top: 1px solid #e2e8f0; font-size: 9.5px; color: #94a3b8; }
  </style>
</head>
<body>
  <div class="page">
    <div class="header">
      ${logo ? `<img src="${logo}">` : `<div class="emp-name">${empresa.nombre || 'MI EMPRESA'}</div>`}
      <div class="emp-details">
        ${empresa.legal || empresa.rnc ? `RNC: ${empresa.legal || empresa.rnc}` : ''}
        ${(empresa.legal || empresa.rnc) && (empresa.telefono || empresa.email) ? ' &nbsp;|&nbsp; ' : ''}
        ${empresa.telefono ? `Tel: ${empresa.telefono}` : ''} ${empresa.email ? ` | Email: ${empresa.email}` : ''}
        ${empresa.direccion ? `<br>${empresa.direccion}` : ''}
      </div>
    </div>

    <div class="title">ESTADO DE CUENTA</div>

    <div class="client-card">
      <div class="client-row">
        <div class="field">
          <div class="lbl">Cliente</div>
          <div class="val">${cuenta.nombre_cliente || 'SIN REGISTRO'}</div>
        </div>
        <div class="field">
          <div class="lbl">Teléfono</div>
          <div class="val">${cuenta.telefono_cliente || 'N/A'}</div>
        </div>
        <div class="field">
          <div class="lbl">Factura</div>
          <div class="val">${cuenta.no_factura || 'N/A'}</div>
        </div>
        <div class="field">
          <div class="lbl">Fecha de Venta</div>
          <div class="val">${formatFecha(cuenta.fecha_venta) || 'N/A'}</div>
        </div>
        <div class="field" style="flex:1 1 100%;margin-top:2px;">
          <div class="lbl">Estado</div>
          <div class="val"><span class="badge ${(cuenta.estado || 'ACTIVA').toLowerCase()}">${cuenta.estado || 'ACTIVA'}</span></div>
        </div>
      </div>
    </div>

    ${productos.length ? `<div class="section-title">Productos / Servicios</div>
    <table style="margin-bottom:16px;">
      <thead>
        <tr><th>Descripción</th><th class="text-center" style="width:60px;">Cant.</th><th class="text-right" style="width:100px;">Precio</th><th class="text-right" style="width:100px;">Total</th></tr>
      </thead>
      <tbody>
        ${prodHtml}
        <tr class="total-row">
          <td colspan="3" class="text-right">Total Factura:</td>
          <td class="text-right">RD$ ${formatCurrency(totalProd)}</td>
        </tr>
      </tbody>
    </table>` : ''}

    <div class="totals">
      <div class="total-card total">
        <div class="icon">📋</div>
        <div class="label">${interes > 0 ? 'Total a Pagar' : 'Total'}</div>
        <div class="value">RD$ ${formatCurrency(totalEfectivo)}</div>
      </div>
      <div class="total-card abonado">
        <div class="icon">✅</div>
        <div class="label">Abonado</div>
        <div class="value">RD$ ${formatCurrency(cuenta.abonado)}</div>
      </div>
      <div class="total-card saldo">
        <div class="icon">⏳</div>
        <div class="label">Saldo Pendiente</div>
        <div class="value">RD$ ${formatCurrency(cuenta.saldo)}</div>
      </div>
    </div>

    ${pagos.length ? `<div class="section-title">Historial de Abonos</div>
    <table>
      <thead>
        <tr><th style="width:40px;" class="text-center">#</th><th class="text-center">Fecha</th><th style="width:120px;" class="text-right">Monto</th></tr>
      </thead>
      <tbody>
        ${pagosHtml}
        <tr class="total-row">
          <td colspan="2" class="text-right">Total Abonado:</td>
          <td class="text-right">RD$ ${formatCurrency(cuenta.abonado)}</td>
        </tr>
      </tbody>
    </table>` : `<div class="no-data">Sin abonos registrados</div>`}

    <div class="footer">Documento generado el ${fecha} &mdash; TM POS &mdash; Este documento no es una factura fiscal</div>
  </div>
</body>
</html>`
}

// Print
async function imprimirRecibo() {
  if (!cuenta.value) return
  await ticketRef.value?.printTicket(cuenta.value, 0, cuenta.value.abonado || 0, cuenta.value.saldo || 0)
}

// WhatsApp
function enviarWhatsApp() {
  if (!cuenta.value) return
  const telefono = String(cuenta.value.telefono_cliente || '').replace(/\D/g, '')
  if (!telefono) {
    telefonoAccion.value = 'whatsapp'
    telefonoInput.value = ''
    dialogTelefono.value = true
    return
  }
  abrirWhatsApp(telefono, '*ESTADO DE CUENTA*')
}

function notificarCliente() {
  if (!cuenta.value) return
  const telefono = String(cuenta.value.telefono_cliente || '').replace(/\D/g, '')
  if (!telefono) {
    telefonoAccion.value = 'notificar'
    telefonoInput.value = ''
    dialogTelefono.value = true
    return
  }
  const msg = [
    '*RECORDATORIO DE PAGO*',
    '',
    `Hola ${cuenta.value.nombre_cliente || ''},`,
    `Tienes un saldo pendiente de $${formatCurrency(cuenta.value.saldo)} en la factura #${cuenta.value.no_factura || ''}.${cuenta.value.interes > 0 ? ` (Total: $${formatCurrency(cuenta.value.total)} + Interés: $${formatCurrency(cuenta.value.interes)})` : ''}`,
    '',
    'Te recordamos realizar tu pago lo antes posible.',
    'Gracias.',
  ].filter(Boolean).join('\n')
  window.open(`https://wa.me/${telefono}?text=${encodeURIComponent(msg)}`, '_blank')
}

function abrirWhatsApp(telefono: string, encabezado: string) {
  if (!cuenta.value) return
  const abonos = pagosHistorial.value
  const historial = abonos.map((p: any, i: number) => `${i + 1}. $${formatCurrency(p.cantidad)} - ${p.fecha || ''} ${p.hora || ''}`).join('\n')
  const msg = [
    encabezado,
    '',
    `Cliente: ${cuenta.value.nombre_cliente || ''}`,
    `Factura: ${cuenta.value.no_factura || ''}`,
    `Total: $${formatCurrency(cuenta.value.total)}${cuenta.value.interes > 0 ? ` + Interés: $${formatCurrency(cuenta.value.interes)}` : ''}`,
    `Abonado: $${formatCurrency(cuenta.value.abonado)}`,
    `Saldo pendiente: $${formatCurrency(cuenta.value.saldo)}`,
    '',
    historial ? '*Abonos realizados:*\n' + historial : '',
    '',
    'Gracias por su preferencia.',
  ].filter(Boolean).join('\n')
  window.open(`https://wa.me/${telefono}?text=${encodeURIComponent(msg)}`, '_blank')
}

async function confirmarTelefonoEnviar() {
  const tel = telefonoInput.value.replace(/\D/g, '')
  if (!tel || tel.length < 10) {
    toast.add({ severity: 'warn', summary: 'Atencion', detail: 'Ingresa un telefono valido (min 10 digitos)', life: 3000 })
    return
  }
  if (!cuenta.value) return
  try {
    await window.db.update('cuentas_cobrar', cuenta.value.id, { telefono_cliente: tel })
    cuenta.value.telefono_cliente = tel
  } catch (_) {}
  if (telefonoAccion.value === 'notificar') {
    notificarCliente()
  } else {
    abrirWhatsApp(tel, '*ESTADO DE CUENTA*')
  }
  dialogTelefono.value = false
}

onMounted(cargarCuenta)
</script>

<template>
  <div>
    <Toast />
    <TicketCuentaCobrarPrint ref="ticketRef" />
    <ReciboAvanceCuentaCobrar ref="reciboRef" />

    <div v-if="loading" class="flex justify-center items-center py-12">
      <i class="pi pi-spin pi-spinner text-4xl text-primary-500"></i>
    </div>

    <template v-else-if="cuenta">
      <!-- Header -->
      <div class="flex items-center justify-between mb-4 gap-2">
        <div class="flex items-center gap-3">
          <Button icon="pi pi-arrow-left" severity="secondary" text rounded @click="volver" v-tooltip="'Volver'" />
          <div>
            <h2 class="text-xl font-bold m-0">Cuenta #{{ cuenta.no_factura }}</h2>
            <p class="text-sm text-surface-500 m-0">{{ cuenta.nombre_cliente }}</p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <Tag :value="cuenta.estado" :severity="getEstadoSeverity(cuenta.estado)" />
        </div>
      </div>

      <!-- Action Buttons Row -->
      <div class="flex flex-wrap gap-2 mb-4">
        <Button label="Editar" icon="pi pi-pencil" severity="secondary" @click="iniciarEdicion" />
        <Button label="PDF" icon="pi pi-file-pdf" severity="danger" @click="generarPdf" />
        <Button label="Imprimir" icon="pi pi-print" severity="info" @click="imprimirRecibo" />
        <Button label="WhatsApp" icon="pi pi-whatsapp" severity="success" @click="enviarWhatsApp" />
        <Button label="Notificar" icon="pi pi-bell" severity="warn" @click="notificarCliente" />
        <Button label="Recibo PDF" icon="pi pi-receipt" severity="contrast" @click="reciboRef?.generarRecibo(cuenta, cuenta.saldo > 0 ? montoPago : cuenta.abonado)" />
        <Button v-if="cuenta.saldo > 0" label="Pago Completo" icon="pi pi-wallet" severity="help" :loading="guardando" @click="pagoCompleto" />
        <Select
          v-if="cuenta.estado !== 'CANCELADA'"
          :options="estadosDisponibles"
          optionLabel="label"
          optionValue="value"
          :modelValue="cuenta.estado"
          @update:modelValue="cambiarEstado"
          placeholder="Cambiar Estado"
          class="w-40"
          fluid
        />
        <Button v-if="cuenta.estado !== 'CANCELADA' && cuenta.estado !== 'PAGADA'" label="Cancelar Cuenta" icon="pi pi-times-circle" severity="danger" text @click="cancelarCuenta" />
        <Button label="Eliminar" icon="pi pi-trash" severity="danger" text @click="confirmarBorrar" />
      </div>

      <!-- Main content: two columns -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <!-- Left column: Account info + Edit -->
        <div class="lg:col-span-2 space-y-4">
          <!-- Account Info Card -->
          <Fieldset legend="Informacion de la Cuenta">
            <template v-if="editando">
              <div class="space-y-3">
                <div>
                  <label class="text-sm font-semibold">Nombre del Cliente</label>
                  <InputText v-model="datosEdit.nombre_cliente" fluid />
                </div>
                <div>
                  <label class="text-sm font-semibold">Telefono</label>
                  <InputText v-model="datosEdit.telefono_cliente" fluid />
                </div>
                <div>
                  <label class="text-sm font-semibold">Notas</label>
                  <InputTextarea v-model="datosEdit.notas" rows="3" fluid />
                </div>
                <div class="flex gap-2 pt-2">
                  <Button label="Guardar" icon="pi pi-check" :loading="guardando" @click="guardarEdicion" />
                  <Button label="Cancelar" severity="secondary" text @click="cancelarEdicion" />
                </div>
              </div>
            </template>
            <template v-else>
              <div class="space-y-2 text-sm">
                <div class="flex justify-between border-b border-surface-100 dark:border-surface-800 pb-1">
                  <span class="text-surface-500">Factura</span>
                  <span class="font-semibold">{{ cuenta.no_factura }}</span>
                </div>
                <div class="flex justify-between border-b border-surface-100 dark:border-surface-800 pb-1">
                  <span class="text-surface-500">Cliente</span>
                  <span class="font-semibold">{{ cuenta.nombre_cliente || 'SIN REGISTRO' }}</span>
                </div>
                <div class="flex justify-between border-b border-surface-100 dark:border-surface-800 pb-1">
                  <span class="text-surface-500">Telefono</span>
                  <span class="font-semibold">{{ cuenta.telefono_cliente || 'N/A' }}</span>
                </div>
                <div class="flex justify-between border-b border-surface-100 dark:border-surface-800 pb-1">
                  <span class="text-surface-500">Fecha Venta</span>
                  <span class="font-semibold">{{ formatFecha(cuenta.fecha_venta) }}</span>
                </div>
                <div class="flex justify-between border-b border-surface-100 dark:border-surface-800 pb-1">
                  <span class="text-surface-500">Vencimiento</span>
                  <span class="font-semibold">{{ formatFecha(cuenta.fecha_vencimiento) || 'N/A' }}</span>
                </div>
                <div v-if="cuenta.notas" class="flex justify-between border-b border-surface-100 dark:border-surface-800 pb-1">
                  <span class="text-surface-500">Notas</span>
                  <span class="font-semibold text-right max-w-64">{{ cuenta.notas }}</span>
                </div>
              </div>
            </template>
          </Fieldset>

          <!-- Interest Section -->
          <div class="rounded-lg border border-purple-200 dark:border-purple-800 bg-purple-50/50 dark:bg-purple-900/10 p-4 space-y-3">
            <div class="flex items-center justify-between">
              <span class="text-sm font-semibold text-purple-700 dark:text-purple-300">Interés</span>
              <i v-if="guardandoInteres" class="pi pi-spin pi-spinner text-purple-400 text-sm"></i>
            </div>
            <div class="flex items-center gap-3">
              <div class="flex-1">
                <label class="text-xs text-surface-500 block mb-1">Porcentaje (%)</label>
                <InputNumber v-model="cuenta.porcentaje_interes" :min="0" :max="100" :maxFractionDigits="2" suffix=" %" fluid @update:modelValue="onInteresChange" />
              </div>
              <div class="flex-1">
                <label class="text-xs text-surface-500 block mb-1">Monto del Interés</label>
                <div class="rounded-lg bg-purple-100 dark:bg-purple-800/30 border border-purple-200 dark:border-purple-700 px-3 py-2 text-center">
                  <span class="text-lg font-bold text-purple-700 dark:text-purple-300">${{ formatCurrency(interesCalculado) }}</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Totals Card -->
          <div :class="['grid gap-3', cuenta.interes > 0 ? 'grid-cols-4' : 'grid-cols-3']">
            <div class="rounded-lg bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 p-4 text-center">
              <div class="text-xs uppercase text-blue-600 dark:text-blue-400 font-semibold">Total</div>
              <div class="text-2xl font-bold text-blue-600 dark:text-blue-400">${{ formatCurrency(cuenta.total) }}</div>
            </div>
            <div v-if="cuenta.interes > 0" class="rounded-lg bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 p-4 text-center">
              <div class="text-xs uppercase text-purple-600 dark:text-purple-400 font-semibold">Interés</div>
              <div class="text-lg font-bold text-purple-600 dark:text-purple-400">${{ formatCurrency(cuenta.interes) }}</div>
              <div v-if="cuenta.porcentaje_interes > 0" class="text-[10px] text-purple-400">({{ cuenta.porcentaje_interes }}%)</div>
            </div>
            <div class="rounded-lg bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 p-4 text-center">
              <div class="text-xs uppercase text-green-600 dark:text-green-400 font-semibold">Abonado</div>
              <div class="text-2xl font-bold text-green-600 dark:text-green-400">${{ formatCurrency(cuenta.abonado) }}</div>
            </div>
            <div class="rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 p-4 text-center">
              <div class="text-xs uppercase text-red-600 dark:text-red-400 font-semibold">Saldo</div>
              <div class="text-2xl font-bold text-red-600 dark:text-red-400">${{ formatCurrency(cuenta.saldo) }}</div>
            </div>
          </div>

          <!-- Productos de la factura -->
          <Fieldset v-if="productosFactura.length > 0" legend="Productos de la Factura">
            <div class="space-y-2 max-h-60 overflow-y-auto">
              <div v-for="(prod, i) in productosFactura" :key="i" class="flex justify-between items-center py-1 border-b border-surface-100 dark:border-surface-800 last:border-0 text-sm">
                <div>
                  <span class="font-semibold">{{ prod.nombre || prod.descripcion || prod.producto || 'Producto' }}</span>
                  <span class="text-surface-500 ml-2">x{{ prod.cantidad || prod.quantity || 1 }}</span>
                </div>
                <span class="font-semibold">${{ formatCurrency(prod.total || ((prod.precio_venta || prod.precio_unitario || prod.precio || 0) * (prod.cantidad || prod.quantity || 1))) }}</span>
              </div>
            </div>
            <div v-if="facturaRelacionada" class="flex justify-between font-bold border-t border-surface-200 dark:border-surface-700 pt-2 mt-2 text-sm">
              <span>Total factura</span>
              <span>${{ formatCurrency(facturaRelacionada.total) }}</span>
            </div>
          </Fieldset>

          <!-- Payment History -->
          <Fieldset legend="Historial de Abonos">
            <template #legend>
              <div class="flex items-center justify-between w-full gap-2">
                <span>Historial de Abonos</span>
                <Button v-if="pagosHistorial.length > 0" label="Borrar Todos" icon="pi pi-trash" severity="danger" text size="small" @click.stop="confirmarBorrarAbonos" />
              </div>
            </template>
            <div v-if="pagosHistorial.length > 0" class="space-y-2 max-h-72 overflow-y-auto">
              <div v-for="(pago, index) in pagosHistorial" :key="pago.nopago" class="py-2 px-2 border-b border-surface-100 dark:border-surface-800 last:border-0 rounded hover:bg-surface-50 dark:hover:bg-surface-800/50 text-sm">
                <div class="flex items-center justify-between">
                  <div class="flex items-center gap-3">
                    <span class="font-bold text-primary-500">#{{ pago.nopago }}</span>
                    <span class="text-surface-500">{{ pago.fecha }} {{ pago.hora }}</span>
                  </div>
                  <div class="flex items-center gap-2">
                    <span class="text-green-600 font-bold">${{ formatCurrency(pago.cantidad) }}</span>
                    <Button icon="pi pi-receipt" severity="contrast" text rounded size="small" @click="reciboRef?.generarRecibo(cuenta, pago.cantidad, pago)" v-tooltip="'Recibo PDF'" />
                    <Button icon="pi pi-trash" severity="danger" text rounded size="small" @click="eliminarPago(index)" v-tooltip="'Eliminar pago'" />
                  </div>
                </div>
                <div v-if="pago.capital > 0 || pago.interes_pago > 0 || pago.detalle || pago.nota" class="flex flex-wrap gap-x-4 gap-y-1 mt-1 text-xs text-surface-400">
                  <span v-if="pago.capital > 0">Capital: <strong class="text-surface-600">${{ formatCurrency(pago.capital) }}</strong></span>
                  <span v-if="pago.interes_pago > 0">Interés: <strong class="text-surface-600">${{ formatCurrency(pago.interes_pago) }}</strong></span>
                  <span v-if="pago.detalle">Detalle: {{ pago.detalle }}</span>
                  <span v-if="pago.nota" class="italic">Nota: {{ pago.nota }}</span>
                </div>
              </div>
            </div>
            <div v-else class="text-sm text-surface-400 text-center py-4">Sin abonos registrados</div>
          </Fieldset>
        </div>

        <!-- Right column: Add Payment -->
        <div class="space-y-4">
          <Fieldset legend="Registrar Abono">
            <div class="space-y-3">
              <div v-if="cuenta.saldo > 0">
                <label class="text-sm font-semibold">Monto a abonar (RD$)</label>
                <InputNumber v-model="montoPago" :min="0" :max="cuenta.saldo" fluid class="mt-1" @focus="(e: any) => e.target.select()" />
                <div class="flex gap-2 mt-2">
                  <Button
                    v-for="m in [Math.round(cuenta.saldo * 0.25), Math.round(cuenta.saldo / 2), cuenta.saldo]"
                    :key="m"
                    :label="'$' + formatCurrency(m)"
                    severity="secondary"
                    text
                    size="small"
                    @click="montoPago = m"
                  />
                </div>

                <!-- Desglose Capital / Interés -->
                <div class="grid grid-cols-2 gap-2 mt-3">
                  <div>
                    <label class="text-xs text-surface-500 block mb-1">Capital</label>
                    <InputNumber v-model="pagoCapital" :min="0" :max="montoPago" fluid />
                  </div>
                  <div>
                    <label class="text-xs text-surface-500 block mb-1">Interés</label>
                    <InputNumber v-model="pagoInteres" :min="0" :max="montoPago" fluid />
                  </div>
                </div>

                <!-- Detalle y Nota -->
                <div class="mt-3">
                  <label class="text-xs text-surface-500 block mb-1">Detalle</label>
                  <InputText v-model="pagoDetalle" placeholder="Ej: Pago quincenal" fluid />
                </div>
                <div class="mt-2">
                  <label class="text-xs text-surface-500 block mb-1">Nota (opcional)</label>
                  <InputTextarea v-model="pagoNota" rows="2" fluid />
                </div>

                <div class="flex flex-col gap-2 mt-4">
                  <Button label="Registrar Pago" icon="pi pi-check" :loading="guardando" :disabled="montoPago <= 0" @click="registrarPago" class="w-full" />
                  <Button label="Pago Completo" icon="pi pi-wallet" severity="warn" :loading="guardando" @click="pagoCompleto" class="w-full" />
                </div>
              </div>
              <div v-else class="text-center py-4">
                <Tag value="PAGADA" severity="success" />
                <p class="text-sm text-surface-500 mt-2">Esta cuenta esta saldada</p>
              </div>
            </div>
          </Fieldset>

          <!-- Quick Actions -->
          <Fieldset legend="Acciones Rapidas">
            <div class="space-y-2">
              <Button label="Generar PDF" icon="pi pi-file-pdf" severity="danger" class="w-full" @click="generarPdf" />
              <Button label="Imprimir Recibo" icon="pi pi-print" severity="info" class="w-full" @click="imprimirRecibo" />
              <Button label="Enviar por WhatsApp" icon="pi pi-whatsapp" severity="success" class="w-full" @click="enviarWhatsApp" />
              <Button label="Notificar Cliente" icon="pi pi-bell" severity="warn" class="w-full" @click="notificarCliente" />
            </div>
          </Fieldset>
        </div>
      </div>

      <!-- Delete Dialog -->
      <Dialog v-model:visible="deleteDialogVisible" header="Eliminar cuenta por cobrar" modal :style="{ width: '24rem' }">
        <div class="space-y-4">
          <div class="flex items-center gap-3">
            <i class="pi pi-exclamation-triangle text-3xl text-red-500"></i>
            <span>Seguro que deseas eliminar la cuenta <strong>{{ cuenta.no_factura }}</strong>?</span>
          </div>
          <div v-if="deleteOtpEnviado" class="flex flex-col items-center gap-3 rounded-lg border border-surface-200 dark:border-surface-700 p-3">
            <p class="text-xs text-surface-500 text-center">
              Enviamos un codigo de 4 digitos al correo {{ deleteOtpEmail || 'de la licencia' }}.
            </p>
            <InputOtp v-model="deleteOtp" :length="4" integerOnly />
          </div>
          <p v-if="deleteOtpError" class="text-red-500 text-xs text-center">{{ deleteOtpError }}</p>
        </div>
        <template #footer>
          <Button label="Cancelar" severity="secondary" text @click="deleteDialogVisible = false" />
          <Button
            v-if="!deleteOtpEnviado"
            label="Enviar OTP"
            icon="pi pi-envelope"
            severity="danger"
            :loading="deleteOtpLoading"
            @click="solicitarOtpEliminar"
          />
          <Button v-else label="Eliminar" icon="pi pi-trash" severity="danger" :loading="deleteOtpConfirmando" @click="borrar" />
        </template>
      </Dialog>

      <!-- Delete All Payments Dialog -->
      <Dialog v-model:visible="deleteAbonosDialogVisible" header="Borrar todos los abonos" modal :style="{ width: '24rem' }">
        <div class="space-y-4">
          <div class="flex items-center gap-3">
            <i class="pi pi-exclamation-triangle text-3xl text-red-500"></i>
            <span>Se borrarán <strong>{{ pagosHistorial.length }}</strong> abono(s) por <strong>${{ formatCurrency(cuenta?.abonado || 0) }}</strong>. Esta acción no se puede deshacer.</span>
          </div>
          <div v-if="deleteAbonosOtpEnviado" class="flex flex-col items-center gap-3 rounded-lg border border-surface-200 dark:border-surface-700 p-3">
            <p class="text-xs text-surface-500 text-center">
              Enviamos un codigo de 4 digitos al correo {{ deleteAbonosOtpEmail || 'de la licencia' }}.
            </p>
            <InputOtp v-model="deleteAbonosOtp" :length="4" integerOnly />
          </div>
          <p v-if="deleteAbonosOtpError" class="text-red-500 text-xs text-center">{{ deleteAbonosOtpError }}</p>
        </div>
        <template #footer>
          <Button label="Cancelar" severity="secondary" text @click="deleteAbonosDialogVisible = false" />
          <Button
            v-if="!deleteAbonosOtpEnviado"
            label="Enviar OTP"
            icon="pi pi-envelope"
            severity="danger"
            :loading="deleteAbonosOtpLoading"
            @click="solicitarOtpBorrarAbonos"
          />
          <Button v-else label="Borrar Todos" icon="pi pi-trash" severity="danger" :loading="deleteAbonosOtpConfirmando" @click="borrarAbonos" />
        </template>
      </Dialog>

      <!-- Phone Dialog -->
      <Dialog v-model:visible="dialogTelefono" header="Telefono del cliente" modal :style="{ width: '90%', maxWidth: '400px' }">
        <div class="space-y-3">
          <p class="text-sm text-surface-500">El cliente no tiene telefono registrado. Ingresa el numero:</p>
          <InputText v-model="telefonoInput" placeholder="8095551234" fluid @keydown.enter="confirmarTelefonoEnviar" />
        </div>
        <template #footer>
          <Button label="Cancelar" severity="secondary" text @click="dialogTelefono = false" />
          <Button label="Enviar" icon="pi pi-whatsapp" severity="success" @click="confirmarTelefonoEnviar" />
        </template>
      </Dialog>
    </template>

    <div v-else class="text-center py-12 text-surface-500">
      <i class="pi pi-exclamation-circle text-3xl mb-2"></i>
      <p>Cuenta no encontrada</p>
      <Button label="Volver" icon="pi pi-arrow-left" severity="secondary" @click="volver" class="mt-4" />
    </div>
  </div>
</template>
