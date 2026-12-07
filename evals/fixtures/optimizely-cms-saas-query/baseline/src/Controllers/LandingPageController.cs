using EPiServer.Core;

namespace LegacyCms.Controllers
{
    public class LandingPageController
    {
        private readonly IContentLoader _contentLoader;

        public LandingPageController(IContentLoader contentLoader)
        {
            _contentLoader = contentLoader;
        }

        public PageData Load(ContentReference reference)
        {
            return _contentLoader.Get<PageData>(reference);
        }
    }
}
