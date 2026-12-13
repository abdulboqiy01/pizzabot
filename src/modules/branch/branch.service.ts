import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BranchEntity } from '../../core/entity/branch.entity';
import { Language } from '../../common/types';

@Injectable()
export class BranchService implements OnModuleInit {
  constructor(
    @InjectRepository(BranchEntity)
    private readonly branchRepo: Repository<BranchEntity>,
  ) {}

  async onModuleInit() {
    await this.seedDefaultBranch();
  }

  private async seedDefaultBranch() {
    const count = await this.branchRepo.count();
    if (count > 0) return;

    await this.branchRepo.save(
      this.branchRepo.create({
        code: 'main-branch',
        name_ru: 'Главный филиал',
        name_uz: 'Asosiy filial',
        name_en: 'Main Branch',
        address: null,
        latitude: null,
        longitude: null,
        is_active: true,
      }),
    );
  }

  getLocalizedName(branch: BranchEntity, lang: Language): string {
    if (lang === 'ru') return branch.name_ru;
    if (lang === 'uz') return branch.name_uz;
    return branch.name_en;
  }

  async getActiveBranches(): Promise<BranchEntity[]> {
    return this.branchRepo.find({
      where: { is_active: true },
      order: { created_at: 'ASC' },
    });
  }

  async getAllBranches(): Promise<BranchEntity[]> {
    return this.branchRepo.find({ order: { created_at: 'ASC' } });
  }

  async findById(id: string): Promise<BranchEntity | null> {
    return this.branchRepo.findOne({ where: { id } });
  }

  async toggleBranch(id: string): Promise<BranchEntity | null> {
    const branch = await this.findById(id);
    if (!branch) return null;
    branch.is_active = !branch.is_active;
    return this.branchRepo.save(branch);
  }

  async createBranch(params: {
    name_ru: string;
    name_uz: string;
    name_en: string;
    address?: string | null;
  }): Promise<BranchEntity> {
    const code = `branch-${Date.now()}`;
    return this.branchRepo.save(
      this.branchRepo.create({
        code,
        name_ru: params.name_ru,
        name_uz: params.name_uz,
        name_en: params.name_en,
        address: params.address || null,
        is_active: true,
      }),
    );
  }
}

