// 16a scripts revise route.ts
import Anthropic from '@anthropic-ai/sdk';
import {NextResponse} from 'next/server';
import {z} from 'zod';
import {createClient} from '@/lib/supabase/server';
import {COST} from '@/lib/pricing';
import {notEnoughCredits, refundCredits, spendCredits} from '@/lib/credits';
import {PRODUCT_COLUMNS, uuidLike, type ProductRow} from '@/lib/products';
import {HONESTY, productContext} from '@/lib/marketing';
import {AiRevision, SCRIPT_COLUMNS, type ScriptRow} from '@/lib/scripts';

export const maxDuration = 60;

const anthropic = new Anthropic();
const Input = z.object({instruction: z.string().trim().min(3).max(300), sectionId: z.string().max(20).optional()});

const tool = {
  name: 'save_sections',
  description: 'Save the rewritten sections.',
  input_schema: {
    type: 'object' as const,
    properties: {
      sections: {
        type: 'array',
        items: {
          type: 'object',
          properties: {id: {type: 'string'}, text: {type: 'string'}},
          required: ['id', 'text'],
        },
      },
    },
    required: ['sections'],
  },
};

export async function POST(req: Request, {params}: {params: Promise<{id: string}>}) {
  const {id} = await params;
  const parsed = Input.safeParse(await req.json().catch(() => null));
  if (!uuidLike.test(id) || !parsed.success) return NextResponse.json({error: 'Please say what to change.'}, {status: 400});
  const {instruction, sectionId} = parsed.data;
  const supabase = await createClient();
  const {data: auth} = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return NextResponse.json({error: 'Please sign in.'}, {status: 401});

  const {data: found} = await supabase.from('scripts').select(SCRIPT_COLUMNS).eq('id', id).maybeSingle();
  const script = found as ScriptRow | null;
  if (!script) return NextResponse.json({error: 'Script not found.'}, {status: 404});
  if (sectionId && !script.sections.some((s) => s.id === sectionId)) {
    return NextResponse.json({error: 'That part of the script was not found.'}, {status: 404});
  }
  const {data: pf} = await supabase.from('products').select(PRODUCT_COLUMNS).eq('id', script.product_id).maybeSingle();
  const product = pf as ProductRow | null;
  if (!product) return NextResponse.json({error: 'Product not found.'}, {status: 404});

  let chargeId: string | null = null;
  try {
    const charge = await spendCredits(user.id, COST.scriptRevise, 'script revise', id);
    if (!charge.ok) return notEnoughCredits(charge.balance, COST.scriptRevise);
    chargeId = charge.id;

    const response = await anthropic.messages.create({
      model: 'claude-sonnet-5-5',
      max_tokens: 3000,
      system:
        'You edit the narration of a marketing video script. Apply the owner\'s instruction and change nothing else. ' +
        (sectionId ? 'Rewrite ONLY the section with the given id and return that one section. ' : 'You may rewrite any section; return every section. ') +
        `Keep the language (${script.language}) and keep it easy to speak aloud. ` +
        HONESTY +
        'You must respond by calling the save_sections tool.',
      tools: [tool],
      messages: [
        {
          role: 'user',
          content:
            `${productContext(product, [])}\n\nCurrent script (id, label, text):\n` +
            script.sections.map((s) => `[${s.id}] ${s.label}: ${s.text}`).join('\n') +
            `\n\nInstruction: ${instruction}${sectionId ? `\nChange only section ${sectionId}.` : ''}\n\nApply it by calling save_sections.`,
        },
      ],
    });
    const block = response.content.find(
      (b): b is Anthropic.Messages.ToolUseBlock => b.type === 'tool_use' && b.name === 'save_sections',
    );
    if (!block) throw new Error('No revision returned');
    const out = AiRevision.parse(block.input);

    // Only the allowed sections are replaced, so unrelated text can never be changed by accident.
    const byId = new Map(out.sections.map((s) => [s.id, s.text]));
    const sections = script.sections.map((s) =>
      (!sectionId || s.id === sectionId) && byId.has(s.id) && byId.get(s.id)!.trim() ? {...s, text: byId.get(s.id)!} : s,
    );
    const {error} = await supabase
      .from('scripts')
      .update({
        sections,
        script_status: 'draft',
        storyboard_status: script.storyboard ? 'draft' : 'none',
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);
    if (error) throw new Error(error.message);
    return NextResponse.json({sections});
  } catch (e) {
    console.error('script revise failed', e);
    await refundCredits(chargeId);
    return NextResponse.json({error: 'Could not change the script. Your credit was returned. Please try again.'}, {status: 502});
  }
}
