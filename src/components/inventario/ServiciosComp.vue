<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import IconField from 'primevue/iconfield'
import InputIcon from 'primevue/inputicon'
import DataTable from 'primevue/datatable'
import Column from 'primevue/column'
import Button from 'primevue/button'
import Dialog from 'primevue/dialog'
import InputText from 'primevue/inputtext'
import InputNumber from 'primevue/inputnumber'
import Textarea from 'primevue/textarea'
import Select from 'primevue/select'
import Fieldset from 'primevue/fieldset'
import { useToast } from 'primevue/usetoast'
import Toast from 'primevue/toast'
import { useAlmacenFilter } from '@/composables/useAlmacenFilter'

const toast = useToast()
const { filterByAlmacen, addAlmacenId } = useAlmacenFilter()

const servicios = ref<any[]>([])
const loading = ref(false)
const viewMode = ref<'table' | 'cards'>('cards')
const dialogVisible = ref(false)
const deleteDialogVisible = ref(false)
const isEditing = ref(false)
const selectedServicio = ref<any>(null)
const busqueda = ref('')

const estados = [
  { label: 'Activo', value: 'activo' },
  { label: 'Inactivo', value: 'inactivo' },
]

const form = ref({
  nombre: '',
  codigo: '',
  descripcion: '',
  costo: 0,
  precio_venta: 0,
  estado: 'activo',
})

const serviciosFiltrados = computed(() => {
  const texto = busqueda.value.toLowerCase().trim()
  if (!texto) return servicios.value
  return servicios.value.filter((servicio: any) =>
    servicio.nombre?.toLowerCase().includes(texto) ||
    servicio.codigo?.toLowerCase().includes(texto) ||
    servicio.descripcion?.toLowerCase().includes(texto)
  )
})

function formatCurrency(value: any) {
  return Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

async function cargarServicios() {
  loading.value = true
  try {
    const res = await window.db.getAll('servicios')
    if (res.success) {
      servicios.value = filterByAlmacen(res.data || [])
    }
  } catch (error) {
    console.error(error)
    toast.add({ severity: 'error', summary: 'Error', detail: 'Error al cargar servicios', life: 3000 })
  } finally {
    loading.value = false
  }
}

function limpiarForm() {
  form.value = {
    nombre: '',
    codigo: '',
    descripcion: '',
    costo: 0,
    precio_venta: 0,
    estado: 'activo',
  }
}

function generarCodigoServicio() {
  const maxId = servicios.value.reduce((max: number, servicio: any) => Math.max(max, Number(servicio.id || 0)), 0)
  const maxCodigo = servicios.value.reduce((max: number, servicio: any) => {
    const match = String(servicio.codigo || '').match(/^SRV(\d+)$/i)
    return Math.max(max, match ? Number(match[1]) : 0)
  }, 0)
  return `SRV${String(Math.max(maxId, maxCodigo) + 1).padStart(5, '0')}`
}

function abrirCrear() {
  isEditing.value = false
  selectedServicio.value = null
  limpiarForm()
  dialogVisible.value = true
}

function abrirEditar(servicio: any) {
  isEditing.value = true
  selectedServicio.value = servicio
  form.value = {
    nombre: servicio.nombre || '',
    codigo: servicio.codigo || '',
    descripcion: servicio.descripcion || '',
    costo: Number(servicio.costo || 0),
    precio_venta: Number(servicio.precio_venta || 0),
    estado: servicio.estado || 'activo',
  }
  dialogVisible.value = true
}

function confirmarBorrar(servicio: any) {
  selectedServicio.value = servicio
  deleteDialogVisible.value = true
}

async function guardar() {
  if (!form.value.nombre.trim()) {
    toast.add({ severity: 'warn', summary: 'Atencion', detail: 'El nombre es requerido', life: 3000 })
    return
  }

  if (Number(form.value.precio_venta || 0) <= 0) {
    toast.add({ severity: 'warn', summary: 'Atencion', detail: 'El precio de venta debe ser mayor que cero', life: 3000 })
    return
  }

  const data = {
    nombre: form.value.nombre.trim().toUpperCase(),
    codigo: isEditing.value ? form.value.codigo.trim().toUpperCase() : generarCodigoServicio(),
    descripcion: form.value.descripcion.trim(),
    costo: Number(form.value.costo || 0),
    precio_venta: Number(form.value.precio_venta || 0),
    estado: form.value.estado,
  }

  try {
    const res = isEditing.value
      ? await window.db.update('servicios', selectedServicio.value.id, data)
      : await window.db.insert('servicios', addAlmacenId(data))

    if (res.success) {
      toast.add({
        severity: 'success',
        summary: 'Exito',
        detail: isEditing.value ? 'Servicio actualizado' : 'Servicio creado',
        life: 3000,
      })
      dialogVisible.value = false
      await cargarServicios()
    } else {
      toast.add({ severity: 'error', summary: 'Error', detail: res.error || 'Error al guardar', life: 3000 })
    }
  } catch (error) {
    console.error(error)
    toast.add({ severity: 'error', summary: 'Error', detail: 'Error al guardar', life: 3000 })
  }
}

async function borrar() {
  if (!selectedServicio.value?.id) return

  try {
    const res = await window.db.delete('servicios', selectedServicio.value.id)
    if (res.success) {
      toast.add({ severity: 'success', summary: 'Exito', detail: 'Servicio eliminado', life: 3000 })
      deleteDialogVisible.value = false
      await cargarServicios()
    } else {
      toast.add({ severity: 'error', summary: 'Error', detail: res.error || 'Error al eliminar', life: 3000 })
    }
  } catch (error) {
    console.error(error)
    toast.add({ severity: 'error', summary: 'Error', detail: 'Error al eliminar', life: 3000 })
  }
}

onMounted(async () => {
  await cargarServicios()
})
</script>

<template>
  <div>
    <Toast />

    <Fieldset legend="Servicios">
      <div class="toolbar-mobile">
        <IconField>
          <InputIcon class="pi pi-search" />
          <InputText v-model="busqueda" placeholder="Buscar servicio..." />
        </IconField>

        <div class="flex items-center gap-2">
          <div class="inline-flex rounded-lg border border-surface-200 dark:border-surface-700 overflow-hidden">
            <button
              class="px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer"
              :class="viewMode === 'table'
                ? 'bg-primary text-primary-contrast'
                : 'bg-surface-0 dark:bg-surface-800 text-surface-600 dark:text-surface-300 hover:bg-surface-100 dark:hover:bg-surface-700'"
              @click="viewMode = 'table'"
            >
              <i class="pi pi-list"></i>
            </button>
            <button
              class="px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer border-l border-surface-200 dark:border-surface-700"
              :class="viewMode === 'cards'
                ? 'bg-primary text-primary-contrast'
                : 'bg-surface-0 dark:bg-surface-800 text-surface-600 dark:text-surface-300 hover:bg-surface-100 dark:hover:bg-surface-700'"
              @click="viewMode = 'cards'"
            >
              <i class="pi pi-th-large"></i>
            </button>
          </div>
          <Button label="Nuevo Servicio" icon="pi pi-plus" @click="abrirCrear" />
        </div>
      </div>

      <DataTable
        v-if="viewMode === 'table'"
        :value="serviciosFiltrados"
        :loading="loading"
        stripedRows
        paginator
        :rows="10"
        :rowsPerPageOptions="[10, 25, 50]"
        dataKey="id"
        responsiveLayout="scroll"
      >
        <Column field="id" header="ID" style="width: 5rem" />
        <Column field="nombre" header="Nombre" sortable />
        <Column field="codigo" header="Codigo" sortable style="width: 9rem" />
        <Column field="precio_venta" header="Precio" sortable style="width: 9rem">
          <template #body="{ data }">RD$ {{ formatCurrency(data.precio_venta) }}</template>
        </Column>
        <Column field="estado" header="Estado" style="width: 8rem">
          <template #body="{ data }">
            <span
              class="text-xs font-semibold px-2 py-0.5 rounded-full"
              :class="data.estado === 'activo'
                ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300'
                : 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300'"
            >
              {{ data.estado }}
            </span>
          </template>
        </Column>
        <Column header="Acciones" style="width: 10rem">
          <template #body="{ data }">
            <div class="flex gap-2">
              <Button icon="pi pi-pencil" severity="info" text rounded @click="abrirEditar(data)" v-tooltip="'Editar'" />
              <Button icon="pi pi-trash" severity="danger" text rounded @click="confirmarBorrar(data)" v-tooltip="'Eliminar'" />
            </div>
          </template>
        </Column>

        <template #empty>
          <div class="text-center py-6 text-surface-500">No hay servicios registrados.</div>
        </template>
      </DataTable>

      <div v-else>
        <div v-if="loading" class="text-center py-10 text-surface-500">Cargando...</div>
        <div v-else-if="serviciosFiltrados.length === 0" class="text-center py-10 text-surface-500">No hay servicios registrados.</div>
        <div v-else class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          <div
            v-for="servicio in serviciosFiltrados"
            :key="servicio.id"
            class="rounded-xl border border-surface-200 dark:border-surface-700 bg-surface-0 dark:bg-surface-800 p-4 flex flex-col gap-3 transition-shadow hover:shadow-md"
          >
            <div class="flex items-center justify-between">
              <span class="text-xs font-mono text-surface-400">{{ servicio.codigo || `#${servicio.id}` }}</span>
              <span
                class="text-xs font-semibold px-2 py-0.5 rounded-full"
                :class="servicio.estado === 'activo'
                  ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300'
                  : 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300'"
              >
                {{ servicio.estado }}
              </span>
            </div>
            <div>
              <h4 class="font-bold text-lg leading-tight">{{ servicio.nombre }}</h4>
              <p class="text-sm text-surface-500 dark:text-surface-400 mt-2">{{ servicio.descripcion || 'Sin descripcion' }}</p>
            </div>
            <div class="flex items-center justify-between mt-auto pt-2 border-t border-surface-100 dark:border-surface-700">
              <span class="font-bold text-primary">RD$ {{ formatCurrency(servicio.precio_venta) }}</span>
              <div class="flex gap-1">
                <Button icon="pi pi-pencil" severity="info" text rounded size="small" @click="abrirEditar(servicio)" v-tooltip="'Editar'" />
                <Button icon="pi pi-trash" severity="danger" text rounded size="small" @click="confirmarBorrar(servicio)" v-tooltip="'Eliminar'" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </Fieldset>

    <Dialog
      v-model:visible="dialogVisible"
      :header="isEditing ? 'Editar Servicio' : 'Nuevo Servicio'"
      modal
      :style="{ width: 'min(34rem, 95vw)' }"
    >
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
        <div class="flex flex-col gap-1 sm:col-span-2">
          <label class="font-semibold text-sm">Nombre</label>
          <InputText v-model="form.nombre" placeholder="Nombre del servicio" class="uppercase" style="text-transform: uppercase;" />
        </div>

        <div class="flex flex-col gap-1">
          <label class="font-semibold text-sm">Codigo</label>
          <InputText :model-value="isEditing ? form.codigo : 'Automatico al guardar'" disabled />
        </div>

        <div class="flex flex-col gap-1">
          <label class="font-semibold text-sm">Costo</label>
          <InputNumber v-model="form.costo" mode="currency" currency="USD" locale="en-US" fluid @focus="(e) => e.target.select()" />
        </div>

        <div class="flex flex-col gap-1">
          <label class="font-semibold text-sm">Precio Venta</label>
          <InputNumber v-model="form.precio_venta" mode="currency" currency="USD" locale="en-US" fluid @focus="(e) => e.target.select()" />
        </div>

        <div class="flex flex-col gap-1">
          <label class="font-semibold text-sm">Estado</label>
          <Select v-model="form.estado" :options="estados" optionLabel="label" optionValue="value" />
        </div>

        <div class="flex flex-col gap-1 sm:col-span-2">
          <label class="font-semibold text-sm">Descripcion</label>
          <Textarea v-model="form.descripcion" rows="3" placeholder="Descripcion del servicio" />
        </div>
      </div>

      <template #footer>
        <Button label="Cancelar" severity="secondary" text @click="dialogVisible = false" />
        <Button :label="isEditing ? 'Actualizar' : 'Guardar'" icon="pi pi-check" @click="guardar" />
      </template>
    </Dialog>

    <Dialog
      v-model:visible="deleteDialogVisible"
      header="Confirmar"
      modal
      :style="{ width: '24rem' }"
    >
      <div class="flex items-center gap-3">
        <i class="pi pi-exclamation-triangle text-3xl text-red-500"></i>
        <span>Seguro que deseas eliminar <strong>{{ selectedServicio?.nombre }}</strong>?</span>
      </div>
      <template #footer>
        <Button label="Cancelar" severity="secondary" text @click="deleteDialogVisible = false" />
        <Button label="Eliminar" icon="pi pi-trash" severity="danger" @click="borrar" />
      </template>
    </Dialog>
  </div>
</template>
