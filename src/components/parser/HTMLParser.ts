import * as cheerio from 'cheerio';
import { HTMLParser, ParsedHTML, HTMLElement } from '../../types';

export class CheerioHTMLParser implements HTMLParser {
  parse(htmlContent: string): ParsedHTML {
    try {
      const $ = cheerio.load(htmlContent, {
        xml: {
          xmlMode: false,
          decodeEntities: true,
        },
      });

      // Extract title
      const title = $('title').text() || '';

      // Extract body text
      const body = $('body').text() || $.text();

      // Extract metadata from meta tags and other common sources
      const metadata: Record<string, string> = {};
      
      $('meta').each((_, elem) => {
        const name = $(elem).attr('name') || $(elem).attr('property') || '';
        const content = $(elem).attr('content') || '';
        if (name && content) {
          metadata[name] = content;
        }
      });

      // Extract structure
      const structure = this.extractStructure($, $('body').length > 0 ? $('body') : $.root());

      return {
        title,
        body,
        metadata,
        structure,
      };
    } catch (error) {
      // Graceful handling of malformed HTML
      // Return partial results with whatever we could extract
      return {
        title: '',
        body: htmlContent.replace(/<[^>]*>/g, ' ').trim(),
        metadata: {},
        structure: [],
      };
    }
  }

  private extractStructure($: cheerio.CheerioAPI, element: cheerio.Cheerio<any>): HTMLElement[] {
    const elements: HTMLElement[] = [];

    element.children().each((_, child) => {
      const $child = $(child);
      const tag = child.tagName || 'text';
      
      // Extract attributes
      const attributes: Record<string, string> = {};
      if (child.type === 'tag' && child.attribs) {
        Object.entries(child.attribs).forEach(([key, value]) => {
          attributes[key] = value;
        });
      }

      // Extract content (text only, not including children)
      const content = $child.contents()
        .filter((_, node) => node.type === 'text')
        .text()
        .trim();

      // Recursively extract children
      const children = this.extractStructure($, $child);

      elements.push({
        tag,
        attributes,
        content,
        children,
      });
    });

    return elements;
  }
}
