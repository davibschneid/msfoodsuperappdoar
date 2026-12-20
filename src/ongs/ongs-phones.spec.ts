import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { OngsService } from './ongs.service';
import { CreateOngDto, UpdateOngDto } from './dto/ong.dto';

function setup(stored: Record<string, unknown> = {}) {
  const docs = new Map<string, Record<string, unknown>>([['ong-1', { name: 'ONG', cnpj: '11222333000181', phone: '(51) 3000-0000', ...stored }]]);
  const docRef = (id: string) => ({
    get: async () => ({ id, exists: docs.has(id), data: () => docs.get(id) }),
    update: async (data: Record<string, unknown>) => { docs.set(id, { ...docs.get(id), ...data }); },
  });
  const collection = {
    doc: (id: string) => docRef(id),
    add: async (data: Record<string, unknown>) => { docs.set('new', data); return { id: 'new' }; },
    where: () => ({ where: () => ({ limit: () => ({ get: async () => ({ docs: [] }) }) }) }),
  };
  const firebase = { collection: () => collection, incrementCatalogVersion: jest.fn() };
  const service = new OngsService(firebase as any, { assertValidSpreadsheet: jest.fn() } as any);
  return { service, docs };
}

const create = {
  cnpj: '11222333000181', name: 'ONG Nova', email: '', phone: '(51) 3000-0000', whatsapp: '(51) 99999-0000',
  phone2: '(51) 3000-1111', whatsapp2: '(51) 98888-0000', cep: '90000-000', city: 'Porto Alegre', state: 'RS',
  neighborhood: 'Centro', address: 'Rua A', number: '10', shareData: false,
};

describe('Segundo telefone e segundo WhatsApp (opcionais)', () => {
  it('validação aceita phone2/whatsapp2 opcionais e continua rejeitando campos desconhecidos', () => {
    const opts = { whitelist: true, forbidNonWhitelisted: true };
    expect(validateSync(plainToInstance(UpdateOngDto, { phone2: '(51) 3000-1111', whatsapp2: '' }), opts)).toHaveLength(0);
    expect(validateSync(plainToInstance(UpdateOngDto, {}), opts)).toHaveLength(0);
    expect(validateSync(plainToInstance(UpdateOngDto, { phone3: 'x' }), opts).length).toBeGreaterThan(0);
    expect(validateSync(plainToInstance(UpdateOngDto, { phone2: 123 }), opts).length).toBeGreaterThan(0);
    const created = validateSync(plainToInstance(CreateOngDto, create), opts);
    expect(created.filter(e => ['phone2', 'whatsapp2'].includes(e.property))).toHaveLength(0);
  });

  it('grava e devolve os números extras no cadastro', async () => {
    const { service, docs } = setup();
    const result = await service.create(create as CreateOngDto);
    expect(docs.get('new')).toMatchObject({ phone2: '(51) 3000-1111', whatsapp2: '(51) 98888-0000' });
    expect(result).toMatchObject({ phone2: '(51) 3000-1111', whatsapp2: '(51) 98888-0000' });
  });

  it('edição altera, limpa com texto vazio e preserva quando o campo não é enviado', async () => {
    const { service, docs } = setup({ phone2: '(51) 3000-1111', whatsapp2: '(51) 98888-0000' });
    await expect(service.update('ong-1', { phone2: '(51) 3000-2222' } as UpdateOngDto)).resolves.toMatchObject({ phone2: '(51) 3000-2222', whatsapp2: '(51) 98888-0000' });
    await service.update('ong-1', { whatsapp2: '' } as UpdateOngDto);
    expect(docs.get('ong-1')).toMatchObject({ phone: '(51) 3000-0000', phone2: '(51) 3000-2222', whatsapp2: '' });
  });

  it('cadastros antigos sem os campos devolvem texto vazio', async () => {
    const { service } = setup();
    await expect(service.findById('ong-1')).resolves.toMatchObject({ phone2: '', whatsapp2: '' });
  });
});
