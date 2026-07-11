import { ref } from 'vue'

export interface AlertaStock {
  nombre: string
  tipo: 'accesorio' | 'serial'
  stock: number
  alerta: number
  id: number
}

export function useStockAlertas() {
  const alertasStock = ref<AlertaStock[]>([])
  const dialogAlertasStock = ref(false)

  async function verificarStockBajo(accesorios: any[], _imeis: any[], seriales: any[]) {
    const alertas: AlertaStock[] = []

    for (const acc of accesorios) {
      const alerta = Number(acc.alerta || 0)
      const stock = Number(acc.cantidad || 0)
      if (alerta > 0 && stock <= alerta) {
        alertas.push({
          nombre: acc.nombre,
          tipo: 'accesorio',
          stock,
          alerta,
          id: acc.id,
        })
      }
    }

    alertasStock.value = alertas.slice(0, 20)
  }

  function setTelefonos(_tels: any[]) {
  }

  function tieneStockBajo(accesorioId: number): boolean {
    return alertasStock.value.some(a => a.tipo === 'accesorio' && a.id === accesorioId)
  }

  function abrirAlertas() {
    dialogAlertasStock.value = true
  }

  return {
    alertasStock,
    dialogAlertasStock,
    verificarStockBajo,
    setTelefonos,
    tieneStockBajo,
    abrirAlertas,
  }
}
